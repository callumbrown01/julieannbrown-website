const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BOOKINGS_FILE = path.join(__dirname, '../../data/bookings.json');

// Verify Stripe webhook signature
function verifyStripeWebhook(body, signature, secret) {
  const hash = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');
  
  return `t=,v1=${hash}` === signature || `v1=${hash}` === signature.split(',').find(s => s.startsWith('v1='));
}

// Get bookings
function getBookings() {
  try {
    return JSON.parse(fs.readFileSync(BOOKINGS_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

// Save bookings
function saveBookings(bookings) {
  fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), 'utf-8');
}

// Send email notification
async function sendNotificationEmail(booking, workshopTitle, totalParticipants) {
  const postData = JSON.stringify({
    userName: booking.name,
    userEmail: booking.email,
    workshopTitle: workshopTitle,
    workshopId: booking.workshopId,
    totalParticipants: totalParticipants || 1
  });

  return new Promise((resolve) => {
    const isProduction = process.env.SITE_URL?.includes('julieannbrown.com.au');
    const hostname = isProduction 
      ? process.env.SITE_URL?.split('//')[1] || 'www.julieannbrown.com.au'
      : 'localhost:9999';
    
    const options = {
      hostname: hostname,
      port: isProduction ? 443 : 9999,
      path: '/.netlify/functions/send-booking-email',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        console.log('Email function response:', res.statusCode, data);
        resolve(res.statusCode === 200);
      });
    });

    req.on('error', (err) => {
      console.error('Error sending notification email:', err.message);
      resolve(false);
    });

    req.write(postData);
    req.end();
  });
}

exports.handler = async (event) => {
  // Only accept POST requests
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const signature = event.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!signature || !secret) {
      console.error('Missing stripe signature or webhook secret');
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Missing webhook configuration' })
      };
    }

    // Verify webhook signature
    if (!verifyStripeWebhook(event.body, signature, secret)) {
      console.error('Invalid stripe signature');
      return {
        statusCode: 403,
        body: JSON.stringify({ error: 'Invalid signature' })
      };
    }

    const stripeEvent = JSON.parse(event.body);
    const eventType = stripeEvent.type;

    // Handle payment success
    if (eventType === 'checkout.session.completed') {
      const session = stripeEvent.data.object;
      const { workshopId, workshopTitle, userName } = session.metadata;
      const userEmail = session.customer_email;

      if (!workshopId) {
        return {
          statusCode: 400,
          body: JSON.stringify({ error: 'Missing workshop info in metadata' })
        };
      }

      // Update booking status to confirmed
      const bookings = getBookings();
      if (bookings[workshopId]) {
        const bookingIndex = bookings[workshopId].findIndex(
          b => b.stripeSessionId === session.id
        );

        if (bookingIndex !== -1) {
          bookings[workshopId][bookingIndex].status = 'confirmed';
          bookings[workshopId][bookingIndex].confirmedAt = new Date().toISOString();
          bookings[workshopId][bookingIndex].stripePaymentId = session.payment_intent;
          saveBookings(bookings);

          // Send confirmation email
          const totalParticipants = bookings[workshopId].filter(b => b.status === 'confirmed').length;
          await sendNotificationEmail(
            bookings[workshopId][bookingIndex],
            workshopTitle,
            totalParticipants
          );

          console.log(`Booking confirmed for ${workshopId}: ${userName}`);
        }
      }
    }

    // Handle payment failure
    if (eventType === 'checkout.session.expired') {
      const session = stripeEvent.data.object;
      const { workshopId } = session.metadata;

      if (workshopId) {
        const bookings = getBookings();
        if (bookings[workshopId]) {
          const bookingIndex = bookings[workshopId].findIndex(
            b => b.stripeSessionId === session.id
          );

          if (bookingIndex !== -1) {
            bookings[workshopId][bookingIndex].status = 'payment_expired';
            saveBookings(bookings);
            console.log(`Payment expired for booking: ${workshopId}`);
          }
        }
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ received: true })
    };
  } catch (error) {
    console.error('Webhook error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  }
};
