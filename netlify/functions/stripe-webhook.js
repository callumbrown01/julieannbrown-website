const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { sendBookingEmails } = require('../../lib/mailer');

const BOOKINGS_FILE = path.join(__dirname, '../../data/bookings.json');

console.log('🔔 [WEBHOOK] Module loaded');

// Simple file-based booking storage
function getBookings() {
  try {
    if (!fs.existsSync(BOOKINGS_FILE)) {
      fs.writeFileSync(BOOKINGS_FILE, '{}', 'utf-8');
    }
    return JSON.parse(fs.readFileSync(BOOKINGS_FILE, 'utf-8'));
  } catch (error) {
    console.error('❌ [WEBHOOK] Error reading bookings:', error.message);
    return {};
  }
}

function saveBookings(bookings) {
  try {
    fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), 'utf-8');
    console.log('✅ [WEBHOOK] Bookings saved');
  } catch (error) {
    console.error('❌ [WEBHOOK] Error saving bookings:', error.message);
  }
}

// Verify the Stripe-Signature header
function verifyStripeSignature(rawBody, header, secret) {
  console.log('🔔 [WEBHOOK] Verifying signature...');
  
  try {
    const parts = header.split(',').map(p => p.trim());
    const timestamp = parts.find(p => p.startsWith('t='))?.slice(2);
    const signatures = parts.filter(p => p.startsWith('v1=')).map(p => p.slice(3));
    
    if (!timestamp || signatures.length === 0) {
      console.log('❌ [WEBHOOK] Missing timestamp or signatures in header');
      return false;
    }

    const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
    if (!Number.isFinite(age) || age > 300) {
      console.log('❌ [WEBHOOK] Signature too old:', age, 'seconds');
      return false;
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest();

    const verified = signatures.some(sig => {
      const given = Buffer.from(sig, 'hex');
      return given.length === expected.length && crypto.timingSafeEqual(given, expected);
    });

    if (verified) {
      console.log('✅ [WEBHOOK] Signature verified');
    } else {
      console.log('❌ [WEBHOOK] Signature mismatch');
    }
    
    return verified;
  } catch (error) {
    console.error('❌ [WEBHOOK] Signature verification error:', error.message);
    return false;
  }
}

exports.handler = async (event) => {
  console.log('🔔 [WEBHOOK] Request received');
  
  try {
    if (event.httpMethod !== 'POST') {
      console.log('❌ [WEBHOOK] Wrong method:', event.httpMethod);
      return { 
        statusCode: 405, 
        body: JSON.stringify({ error: 'Method not allowed' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    console.log('🔔 [WEBHOOK] POST request detected');

    const signature = event.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    console.log('🔔 [WEBHOOK] Checking headers...');
    console.log('   - Signature header:', signature ? 'present' : 'MISSING');
    console.log('   - Secret env var:', secret ? 'set' : 'MISSING');

    if (!signature) {
      console.log('❌ [WEBHOOK] No stripe-signature header');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Missing stripe-signature header' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (!secret) {
      console.log('❌ [WEBHOOK] STRIPE_WEBHOOK_SECRET not set in environment');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Webhook secret not configured' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Get raw body for signature verification
    const rawBody = Buffer.from(event.body || '', event.isBase64Encoded ? 'base64' : 'utf8');

    if (!verifyStripeSignature(rawBody, signature, secret)) {
      console.log('❌ [WEBHOOK] Signature verification failed');
      return { 
        statusCode: 403, 
        body: JSON.stringify({ error: 'Invalid signature' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Parse the event
    const stripeEvent = JSON.parse(event.body);
    console.log('📦 [WEBHOOK] Event type:', stripeEvent.type);

    if (stripeEvent.type === 'checkout.session.completed') {
      const session = stripeEvent.data.object;
      console.log('💳 [WEBHOOK] Payment completed:', session.id);
      
      const { workshopId, workshopTitle, userName } = session.metadata || {};
      const userEmail = session.customer_email;

      console.log('💳 [WEBHOOK] Workshop:', workshopId);
      console.log('💳 [WEBHOOK] User:', userName, '<' + userEmail + '>');

      if (!workshopId || !userName) {
        console.log('❌ [WEBHOOK] Missing metadata');
        return { 
          statusCode: 400, 
          body: JSON.stringify({ error: 'Missing metadata' }),
          headers: { 'Content-Type': 'application/json' }
        };
      }

      // Update booking
      const bookings = getBookings();
      if (!bookings[workshopId]) {
        bookings[workshopId] = [];
      }

      const bookingIndex = bookings[workshopId].findIndex(
        b => b.stripeSessionId === session.id
      );

      console.log('💾 [WEBHOOK] Looking for booking, found at index:', bookingIndex);

      if (bookingIndex !== -1) {
        console.log('💾 [WEBHOOK] Updating existing booking');
        bookings[workshopId][bookingIndex].status = 'confirmed';
        bookings[workshopId][bookingIndex].confirmedAt = new Date().toISOString();
        bookings[workshopId][bookingIndex].stripePaymentId = session.payment_intent;
      } else {
        console.log('💾 [WEBHOOK] Creating new booking entry');
        bookings[workshopId].push({
          id: session.id,
          name: userName,
          email: userEmail,
          status: 'confirmed',
          stripeSessionId: session.id,
          createdAt: new Date().toISOString(),
          confirmedAt: new Date().toISOString(),
          stripePaymentId: session.payment_intent,
          workshopTitle: workshopTitle
        });
      }

      saveBookings(bookings);
      console.log('✅ [WEBHOOK] Booking confirmed');

      // Send confirmation emails to Jules and Callum
      try {
        const totalParticipants = bookings[workshopId].filter(b => b.status === 'confirmed').length;
        await sendBookingEmails({
          userName,
          userEmail,
          workshopTitle,
          bookingRef: session.id,
          totalParticipants
        });
        console.log('✅ [WEBHOOK] Confirmation emails sent');
      } catch (emailError) {
        console.error('⚠️ [WEBHOOK] Email sending failed:', emailError.message);
        // Don't fail the webhook if email fails - the booking is already confirmed
      }
    } else if (stripeEvent.type === 'checkout.session.expired') {
      const session = stripeEvent.data.object;
      const { workshopId } = session.metadata || {};
      
      if (workshopId) {
        const bookings = getBookings();
        if (bookings[workshopId]) {
          const bookingIndex = bookings[workshopId].findIndex(b => b.stripeSessionId === session.id);
          if (bookingIndex !== -1) {
            bookings[workshopId][bookingIndex].status = 'payment_expired';
            saveBookings(bookings);
            console.log('⏱️ [WEBHOOK] Booking marked expired');
          }
        }
      }
    } else {
      console.log('ℹ️ [WEBHOOK] Event ignored (type: ' + stripeEvent.type + ')');
    }

    console.log('✅ [WEBHOOK] Complete');
    return { 
      statusCode: 200, 
      body: JSON.stringify({ received: true }),
      headers: { 'Content-Type': 'application/json' }
    };

  } catch (error) {
    console.error('❌ [WEBHOOK] EXCEPTION:', error.message);
    console.error('❌ [WEBHOOK] Stack:', error.stack);
    return { 
      statusCode: 500, 
      body: JSON.stringify({ error: error.message }),
      headers: { 'Content-Type': 'application/json' }
    };
  }
};
