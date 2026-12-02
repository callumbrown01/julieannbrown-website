const https = require('https');
const fs = require('fs');
const path = require('path');

// In-memory bookings storage (for production, use Netlify Blobs or external DB)
const BOOKINGS_FILE = path.join(__dirname, '../../data/bookings.json');

// Ensure bookings file exists
function ensureBookingsFile() {
  try {
    if (!fs.existsSync(BOOKINGS_FILE)) {
      fs.writeFileSync(BOOKINGS_FILE, JSON.stringify({}), 'utf-8');
    }
  } catch (error) {
    console.error('Error ensuring bookings file:', error);
  }
}

// Get all bookings
function getBookings() {
  ensureBookingsFile();
  try {
    return JSON.parse(fs.readFileSync(BOOKINGS_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

// Save bookings
function saveBookings(bookings) {
  ensureBookingsFile();
  try {
    fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error saving bookings:', error);
  }
}

// Create Stripe checkout session
async function createStripeCheckout(email, workshopId, workshopTitle, price, userName) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    throw new Error('STRIPE_SECRET_KEY not configured in Netlify environment variables');
  }

  const amount = Math.round(price * 100); // Convert to cents
  const siteUrl = process.env.SITE_URL || 'https://julieannbrown.com.au';

  const postData = JSON.stringify({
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
  });

  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.stripe.com',
      path: '/v1/checkout/sessions',
      method: 'POST',
      auth: `${stripeKey}:`,
      headers: {
        'Content-Type': 'application/json',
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

exports.handler = async (event) => {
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

      // Store temporary booking (pending payment)
      const bookings = getBookings();
      if (!bookings[workshopId]) {
        bookings[workshopId] = [];
      }

      const booking = {
        id: session.id,
        name: name,
        email: email,
        status: 'pending_payment',
        stripeSessionId: session.id,
        createdAt: new Date().toISOString(),
        workshopTitle: workshopTitle
      };

      bookings[workshopId].push(booking);
      saveBookings(bookings);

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

    const bookings = getBookings();
    const workshopBookings = bookings[workshop] || [];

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
