import { fromLambda } from '../../lib/lambda-adapter.mjs';
import crypto from 'crypto';
import bookingsDb from '../../lib/bookings-db.mjs';
import deliverBookingEmailsModule from '../../lib/booking-emails.mjs';
const { deliverBookingEmails } = deliverBookingEmailsModule;

// Helper function for better logging
function logEvent(level, message, data = '') {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] [${level}] ${message} ${data}`;
  console.log(logEntry);
  
  // Also attempt to write to a temporary log file for debugging
  if (level === 'ERROR') {
    console.error(logEntry);
  }
}

logEvent('INFO', '🔔 [WEBHOOK] Module loaded');

function json(statusCode, body) {
  return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

// Verify the Stripe-Signature header
function verifyStripeSignature(rawBody, header, secret) {
  logEvent('INFO', '🔔 [WEBHOOK] Verifying signature...');
  
  try {
    const parts = header.split(',').map(p => p.trim());
    const timestamp = parts.find(p => p.startsWith('t='))?.slice(2);
    const signatures = parts.filter(p => p.startsWith('v1=')).map(p => p.slice(3));
    
    if (!timestamp || signatures.length === 0) {
      logEvent('WARN', '❌ [WEBHOOK] Missing timestamp or signatures in header');
      return false;
    }

    const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
    if (!Number.isFinite(age) || age > 300) {
      logEvent('WARN', '❌ [WEBHOOK] Signature too old:', age + ' seconds');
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
      logEvent('INFO', '✅ [WEBHOOK] Signature verified');
    } else {
      logEvent('WARN', '❌ [WEBHOOK] Signature mismatch');
    }
    
    return verified;
  } catch (error) {
    logEvent('ERROR', '❌ [WEBHOOK] Signature verification error:', error.message);
    return false;
  }
}

const handler = async (event) => {
  logEvent('INFO', '🔔 [WEBHOOK] Request received');
  
  try {
    if (event.httpMethod !== 'POST') {
      logEvent('WARN', '❌ [WEBHOOK] Wrong method:', event.httpMethod);
      return { 
        statusCode: 405, 
        body: JSON.stringify({ error: 'Method not allowed' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    const signature = event.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    logEvent('INFO', '🔔 [WEBHOOK] Checking headers...');
    logEvent('INFO', '   - Signature header: ' + (signature ? 'present' : 'MISSING'));
    logEvent('INFO', '   - Secret env var: ' + (secret ? 'set' : 'MISSING'));

    if (!signature) {
      logEvent('WARN', '❌ [WEBHOOK] No stripe-signature header');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Missing stripe-signature header' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (!secret) {
      logEvent('WARN', '❌ [WEBHOOK] STRIPE_WEBHOOK_SECRET not set');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Webhook secret not configured' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Get raw body for signature verification
    const rawBody = Buffer.from(event.body || '', event.isBase64Encoded ? 'base64' : 'utf8');

    if (!verifyStripeSignature(rawBody, signature, secret)) {
      logEvent('WARN', '❌ [WEBHOOK] Signature verification failed');
      return { 
        statusCode: 403, 
        body: JSON.stringify({ error: 'Invalid signature' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Parse the event
    const stripeEvent = JSON.parse(rawBody.toString('utf8'));
    logEvent('INFO', '📦 [WEBHOOK] Event type:', stripeEvent.type);

    const session = stripeEvent.data && stripeEvent.data.object;

    if (
      stripeEvent.type === 'checkout.session.completed' ||
      stripeEvent.type === 'checkout.session.async_payment_succeeded'
    ) {
      if (!session || !session.id) {
        logEvent('WARN', '❌ [WEBHOOK] Event has no session object; ignoring');
        return json(200, { received: true, ignored: true });
      }
      logEvent('INFO', '💳 [WEBHOOK] Checkout completed:', session.id);

      if (stripeEvent.type === 'checkout.session.completed' && session.payment_status === 'unpaid') {
        logEvent('INFO', '⏳ [WEBHOOK] Payment still pending; waiting for async_payment_succeeded');
        return json(200, { received: true });
      }

      const { workshopId, workshopTitle, userName, classId, classLabel, classDates } = session.metadata || {};
      if (!workshopId) {
        // Not a workshop booking — acknowledge so Stripe doesn't keep retrying.
        logEvent('INFO', 'ℹ️ [WEBHOOK] No workshopId metadata; ignoring');
        return json(200, { received: true, ignored: true });
      }

      const userEmail = session.customer_email || (session.customer_details && session.customer_details.email) || null;
      const name = userName || (session.customer_details && session.customer_details.name) || 'Guest';

      // 1. Record the confirmed booking (shows in the admin panel)
      await bookingsDb.confirmBooking({
        sessionId: session.id,
        workshopId,
        workshopTitle,
        name,
        email: userEmail,
        paymentId: session.payment_intent || null,
        classId,
        classLabel,
        classDates: classDates ? classDates.split(',').filter(Boolean) : null
      });
      logEvent('INFO', '✅ [WEBHOOK] Booking confirmed in database:', session.id);

      // 2. Send confirmation + admin emails (only once, even if Stripe retries).
      // The booking is already saved, so always acknowledge Stripe with 200.
      // If the email fails, the scheduled retry-booking-emails job resends it;
      // returning 500 here would make Stripe retry (and eventually disable)
      // the webhook endpoint for a problem it can't fix.
      const result = await deliverBookingEmails({
        sessionId: session.id,
        workshopId,
        workshopTitle,
        classId,
        classLabel,
        name,
        email: userEmail,
        bookingRef: session.client_reference_id || session.id
      });
      if (result.sent) {
        logEvent('INFO', '✅ [WEBHOOK] Booking emails sent');
      } else if (result.alreadySent) {
        logEvent('INFO', 'ℹ️ [WEBHOOK] Emails already sent for this booking');
      } else {
        logEvent('ERROR', '❌ [WEBHOOK] Booking saved but email failed; queued for retry:', result.error);
        return json(200, { received: true, bookingSaved: true, emailSent: false, emailError: result.error });
      }
    } else if (
      stripeEvent.type === 'checkout.session.expired' ||
      stripeEvent.type === 'checkout.session.async_payment_failed'
    ) {
      if (session && session.id) await bookingsDb.markExpired(session.id);
      logEvent('INFO', '⏱️ [WEBHOOK] Booking marked expired:', session.id);
    } else {
      logEvent('INFO', 'ℹ️ [WEBHOOK] Event ignored (type: ' + stripeEvent.type + ')');
    }

    logEvent('INFO', '✅ [WEBHOOK] Complete');
    return { 
      statusCode: 200, 
      body: JSON.stringify({ received: true }),
      headers: { 'Content-Type': 'application/json' }
    };

  } catch (error) {
    logEvent('ERROR', '❌ [WEBHOOK] EXCEPTION:', error.message);
    logEvent('ERROR', '❌ [WEBHOOK] Stack:', error.stack);
    return { 
      statusCode: 500, 
      body: JSON.stringify({ error: error.message }),
      headers: { 'Content-Type': 'application/json' }
    };
  }
};

export default fromLambda(handler);
