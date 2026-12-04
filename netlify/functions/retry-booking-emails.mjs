import { fromLambda } from '../../lib/lambda-adapter.mjs';
// Scheduled job: resends booking emails that failed when the Stripe webhook
// ran (e.g. Resend was down, the API key was wrong, or the domain wasn't yet
// verified). Runs every 15 minutes.
import bookingsDb from '../../lib/bookings-db.mjs';
import deliverBookingEmailsModule from '../../lib/booking-emails.mjs';
const { deliverBookingEmails } = deliverBookingEmailsModule;

const handler = async () => {
  const pending = await bookingsDb.listUnsentConfirmed();
  if (pending.length === 0) return { statusCode: 200 };

  console.log(`🔁 [EMAIL RETRY] ${pending.length} booking(s) with unsent emails`);
  for (const row of pending) {
    const result = await deliverBookingEmails({
      sessionId: row.stripe_session_id,
      workshopId: row.workshop_id,
      workshopTitle: row.workshop_title,
      classId: row.class_id,
      classLabel: row.class_label,
      name: row.name,
      email: row.email,
      bookingRef: row.stripe_session_id
    });
    console.log(`🔁 [EMAIL RETRY] ${row.stripe_session_id}: ${result.sent ? 'sent' : result.error || 'skipped'}`);
  }
  return { statusCode: 200 };
};


export default fromLambda(handler);
export const config = { schedule: '*/15 * * * *' };
