const crypto = require('crypto');
const bookingsDb = require('../../lib/bookings-db');
const { sendBookingEmails } = require('../../lib/mailer');

const SIGNATURE_TOLERANCE_SECONDS = 300;

// Verify the Stripe-Signature header against the raw request body.
function verifyStripeSignature(rawBody, header, secret) {
  const parts = header.split(',').map(p => p.trim());
  const timestamp = parts.find(p => p.startsWith('t='))?.slice(2);
  const signatures = parts.filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  if (!timestamp || signatures.length === 0) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(age) || age > SIGNATURE_TOLERANCE_SECONDS) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();

  // Stripe may send several v1 signatures (e.g. while rolling secrets).
  return signatures.some(sig => {
    const given = Buffer.from(sig, 'hex');
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  const signature = event.headers['stripe-signature'] || event.headers['Stripe-Signature'];
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature) return json(400, { error: 'Missing stripe-signature header' });
  if (!secret) {
    console.error('❌ [WEBHOOK] STRIPE_WEBHOOK_SECRET not configured');
    return json(500, { error: 'Webhook secret not configured' });
  }

  // Netlify may deliver the body base64-encoded; the signature is computed over the raw bytes.
  const rawBody = Buffer.from(event.body || '', event.isBase64Encoded ? 'base64' : 'utf8');

  if (!verifyStripeSignature(rawBody, signature, secret)) {
    console.error('❌ [WEBHOOK] Signature verification failed (check STRIPE_WEBHOOK_SECRET matches this endpoint in Stripe)');
    return json(400, { error: 'Invalid signature' });
  }

  let stripeEvent;
  try {
    stripeEvent = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return json(400, { error: 'Invalid JSON' });
  }

  console.log(`📦 [WEBHOOK] ${stripeEvent.type} ${stripeEvent.id}`);
  const session = stripeEvent.data?.object || {};
  const { workshopId, workshopTitle, userName } = session.metadata || {};

  try {
    if (
      stripeEvent.type === 'checkout.session.completed' ||
      stripeEvent.type === 'checkout.session.async_payment_succeeded'
    ) {
      if (stripeEvent.type === 'checkout.session.completed' && session.payment_status === 'unpaid') {
        console.log('⏳ [WEBHOOK] Session completed but payment still pending; waiting for async event');
        return json(200, { received: true });
      }

      if (!workshopId) {
        // Not one of our booking sessions — acknowledge so Stripe stops retrying.
        console.log('ℹ️ [WEBHOOK] No workshopId metadata; ignoring');
        return json(200, { received: true, ignored: true });
      }

      const userEmail = session.customer_email || session.customer_details?.email || null;
      const name = userName || session.customer_details?.name || 'Guest';

      await bookingsDb.confirmBooking({
        sessionId: session.id,
        workshopId,
        workshopTitle,
        name,
        email: userEmail,
        paymentId: session.payment_intent || null
      });
      console.log(`✅ [WEBHOOK] Booking ${session.id} confirmed`);

      // Only the first delivery of this event sends emails.
      if (await bookingsDb.claimEmailSend(session.id)) {
        try {
          const totalParticipants = await bookingsDb.countConfirmed(workshopId);
          await sendBookingEmails({
            userName: name,
            userEmail,
            workshopTitle: workshopTitle || workshopId,
            bookingRef: session.client_reference_id || session.id,
            totalParticipants
          });
        } catch (emailError) {
          // Release the claim and return 500 so Stripe retries the emails later.
          await bookingsDb.releaseEmailSend(session.id);
          console.error(`❌ [EMAIL] ${emailError.code || ''} ${emailError.responseCode || ''} ${emailError.message}`);
          return json(500, { error: 'Booking saved but email failed; Stripe will retry' });
        }
      } else {
        console.log('ℹ️ [WEBHOOK] Emails already sent for this booking');
      }
    } else if (
      stripeEvent.type === 'checkout.session.expired' ||
      stripeEvent.type === 'checkout.session.async_payment_failed'
    ) {
      await bookingsDb.markExpired(session.id);
      console.log(`⏱️ [WEBHOOK] Booking ${session.id} marked expired`);
    }

    return json(200, { received: true });
  } catch (error) {
    console.error(`❌ [WEBHOOK] ${error.message}`, error.stack);
    return json(500, { error: 'Webhook processing failed' });
  }
};
