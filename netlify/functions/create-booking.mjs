import { fromLambda } from '../../lib/lambda-adapter.mjs';
import https from 'https';
import bookingsDb from '../../lib/bookings-db.mjs';

// Convert nested object to Stripe form-encoded format
function encodeStripePayload(obj, prefix = '') {
  const params = [];
  for (const key in obj) {
    const value = obj[key];
    const fullKey = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (typeof item === 'object') {
          params.push(...encodeStripePayload(item, `${fullKey}[${index}]`));
        } else {
          params.push(`${fullKey}[${index}]=${encodeURIComponent(item)}`);
        }
      });
    } else if (typeof value === 'object' && value !== null) {
      params.push(...encodeStripePayload(value, fullKey));
    } else if (value !== null && value !== undefined) {
      params.push(`${fullKey}=${encodeURIComponent(value)}`);
    }
  }
  return params;
}

// Create Stripe checkout session
async function createStripeCheckout(email, workshopId, workshopTitle, price, userName) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    throw new Error('STRIPE_SECRET_KEY not configured in Netlify environment variables');
  }

  const amount = Math.round(price * 100); // Convert to cents
  const siteUrl = process.env.SITE_URL || 'https://julieannbrown.com.au';

  const payload = {
    payment_method_types: ['card'],
    mode: 'payment',
    success_url: `${siteUrl}/workshops.html?success=true&workshop=${workshopId}`,
    cancel_url: `${siteUrl}/workshops.html?cancelled=true`,
    customer_email: email,
    client_reference_id: `${workshopId}-${Date.now()}`,
    metadata: {
      workshopId: workshopId,
      workshopTitle: workshopTitle,
      userName: userName
    },
    line_items: [
      {
        price_data: {
          currency: 'aud',
          product_data: {
            name: workshopTitle
          },
          unit_amount: amount
        },
        quantity: 1
      }
    ]
  };

  const postData = encodeStripePayload(payload).join('&');

  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.stripe.com',
      path: '/v1/checkout/sessions',
      method: 'POST',
      auth: `${stripeKey}:`,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          if (res.statusCode === 200) {
            resolve(response);
          } else {
            reject(new Error(response.error?.message || 'Stripe API error'));
          }
        } catch (err) {
          reject(err);
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

const handler = async (event) => {
  // Handle CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      },
      body: ''
    };
  }

  // Handle POST - create booking
  if (event.httpMethod === 'POST') {
    try {
      const { name, email, workshopId, workshopTitle, price } = JSON.parse(event.body);

      if (!name || !email || !workshopId || !workshopTitle || !price) {
        return {
          statusCode: 400,
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ error: 'Missing required fields' })
        };
      }

      // Create Stripe checkout session
      const session = await createStripeCheckout(email, workshopId, workshopTitle, price, name);

      // Store pending booking; the Stripe webhook confirms it after payment
      try {
        await bookingsDb.createPendingBooking({
          sessionId: session.id,
          workshopId,
          workshopTitle,
          name,
          email
        });
      } catch (dbError) {
        // The webhook will still create the booking on payment, so don't block checkout
        console.error('Could not save pending booking:', dbError.message);
      }

      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          success: true,
          checkoutUrl: session.url,
          message: 'Redirect to Stripe checkout'
        })
      };
    } catch (error) {
      console.error('Error creating booking:', error.message, error);
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          success: false,
          error: error.message || 'Error creating booking. Please ensure Stripe is configured in Netlify environment variables.'
        })
      };
    }
  }

  // Handle GET - retrieve bookings
  if (event.httpMethod === 'GET') {
    // Get bookings for a workshop
    const { workshop } = event.queryStringParameters || {};
    
    if (!workshop) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: 'Workshop ID required' })
      };
    }

    const workshopBookings = (await bookingsDb.listBookings(workshop))
      .map(b => ({ status: b.status, createdAt: b.createdAt }));

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ bookings: workshopBookings })
    };
  }

  // Method not allowed
  return {
    statusCode: 405,
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ error: 'Method not allowed' })
  };
};

export default fromLambda(handler);
