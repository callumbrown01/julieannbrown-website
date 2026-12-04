import { fromLambda } from '../../lib/lambda-adapter.mjs';
import https from 'https';
import bookingsDb from '../../lib/bookings-db.mjs';
import { findClass, listClasses } from '../../lib/workshop-catalog.mjs';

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
async function createStripeCheckout({ email, workshopId, workshopTitle, price, userName, classId, classLabel, classDates }) {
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
    client_reference_id: `${workshopId}-${classId}-${Date.now()}`,
    // Short expiry so abandoned checkouts don't linger
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    metadata: {
      workshopId: workshopId,
      workshopTitle: workshopTitle,
      userName: userName,
      classId: classId,
      classLabel: classLabel,
      classDates: classDates.join(',')
    },
    line_items: [
      {
        price_data: {
          currency: 'aud',
          product_data: {
            name: `${workshopTitle} — ${classLabel}`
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
      const { name, email, phone, workshopId, classId } = JSON.parse(event.body || '{}');

      if (!name || !email || !workshopId || !classId) {
        return {
          statusCode: 400,
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ error: 'Missing required fields' })
        };
      }

      const found = findClass(workshopId, classId);
      if (!found || !found.price) {
        return {
          statusCode: 400,
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ success: false, error: 'That class could not be found. Please refresh the page and try again.' })
        };
      }

      const { workshop, session: cls, capacity, price } = found;
      const classDates = cls.dates;

      if (classDates[0] < new Date().toISOString().slice(0, 10)) {
        return {
          statusCode: 409,
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ success: false, error: 'This class has already started and can no longer be booked.' })
        };
      }

      // Check there is a paid place left and create the Stripe checkout
      // session. The place is only taken once the Stripe webhook confirms
      // payment.
      const result = await bookingsDb.reserveSeat(
        {
          dates: classDates,
          capacity,
          workshopId,
          workshopTitle: workshop.title,
          classId,
          classLabel: cls.label,
          name,
          email,
          phone
        },
        () => createStripeCheckout({
          email,
          workshopId,
          workshopTitle: workshop.title,
          price,
          userName: name,
          classId,
          classLabel: cls.label,
          classDates
        })
      );

      if (result.full) {
        return {
          statusCode: 409,
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ success: false, full: true, error: 'Sorry, this class is now full. Please choose another date.' })
        };
      }

      const session = result.session;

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

  // Handle GET - seats remaining in every class, keyed "workshopId:classId"
  if (event.httpMethod === 'GET') {
    try {
      const taken = await bookingsDb.seatsTakenByDate();
      const today = new Date().toISOString().slice(0, 10);
      const classes = {};
      for (const c of listClasses()) {
        const used = Math.max(0, ...c.dates.map(d => taken[d] || 0));
        classes[`${c.workshopId}:${c.classId}`] = {
          remaining: Math.max(0, c.capacity - used),
          capacity: c.capacity,
          started: c.dates[0] < today
        };
      }
      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ classes })
      };
    } catch (error) {
      console.error('Error loading availability:', error.message);
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: 'Could not load availability' })
      };
    }
  }

  // Method not allowed
  return {
    statusCode: 405,
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ error: 'Method not allowed' })
  };
};

export default fromLambda(handler);
