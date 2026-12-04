// Sends the customer + admin emails for a confirmed booking exactly once.
// Used by the Stripe webhook and by the scheduled retry job.
import bookingsDb from './bookings-db.mjs';
import mailer from './mailer.js';

const { sendBookingEmails } = mailer;

export async function deliverBookingEmails({ sessionId, workshopId, workshopTitle, classId, classLabel, name, email, bookingRef }) {
  if (!(await bookingsDb.claimEmailSend(sessionId))) {
    return { sent: false, alreadySent: true };
  }
  try {
    const totalParticipants = await bookingsDb.countConfirmed(workshopId, classId);
    const title = workshopTitle || workshopId;
    await sendBookingEmails({
      userName: name,
      userEmail: email,
      workshopTitle: classLabel ? `${title} — ${classLabel}` : title,
      bookingRef: bookingRef || sessionId,
      totalParticipants
    });
    await bookingsDb.clearEmailError(sessionId);
    return { sent: true };
  } catch (error) {
    const message = `${error.responseCode || ''} ${error.message || error}`.trim();
    try {
      await bookingsDb.recordEmailFailure(sessionId, message);
    } catch (dbError) {
      console.error('❌ [EMAIL] Could not record email failure:', dbError.message);
      await bookingsDb.releaseEmailSend(sessionId).catch(() => {});
    }
    console.error('❌ [EMAIL] Send failed:', message);
    if (error.responseCode === 401 || error.responseCode === 400 && /api key/i.test(error.message)) {
      console.error('❌ [EMAIL] Resend rejected the API key. Check RESEND_API_KEY in the Netlify environment variables.');
    }
    if (error.responseCode === 403 || /not verified/i.test(error.message || '')) {
      console.error('❌ [EMAIL] The sending domain is not verified in Resend. Verify julieannbrown.com.au under Domains in the Resend dashboard.');
    }
    return { sent: false, error: message };
  }
}

export default { deliverBookingEmails };
