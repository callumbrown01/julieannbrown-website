// Shared booking storage backed by Netlify Database (Postgres).
// Functions run on read-only, ephemeral file systems, so bookings cannot be
// stored in data/bookings.json at runtime.
import { getDatabase } from '@netlify/database';

let db;
function sql() {
  if (!db) db = getDatabase();
  return db.sql;
}

function toApi(row) {
  return {
    id: row.stripe_session_id,
    stripeSessionId: row.stripe_session_id,
    workshopId: row.workshop_id,
    workshopTitle: row.workshop_title,
    name: row.name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    stripePaymentId: row.stripe_payment_id,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
    emailsSentAt: row.emails_sent_at,
    emailError: row.email_error
  };
}

async function createPendingBooking({ sessionId, workshopId, workshopTitle, name, email, phone }) {
  await sql()`
    INSERT INTO bookings (stripe_session_id, workshop_id, workshop_title, name, email, phone, status)
    VALUES (${sessionId}, ${workshopId}, ${workshopTitle}, ${name}, ${email}, ${phone || null}, 'pending_payment')
    ON CONFLICT (stripe_session_id) DO NOTHING
  `;
}

// Marks a booking confirmed (creating it if the pending row is missing).
async function confirmBooking({ sessionId, workshopId, workshopTitle, name, email, paymentId }) {
  const [row] = await sql()`
    INSERT INTO bookings (stripe_session_id, workshop_id, workshop_title, name, email, status, stripe_payment_id, confirmed_at)
    VALUES (${sessionId}, ${workshopId}, ${workshopTitle}, ${name}, ${email}, 'confirmed', ${paymentId}, NOW())
    ON CONFLICT (stripe_session_id) DO UPDATE SET
      status = 'confirmed',
      stripe_payment_id = EXCLUDED.stripe_payment_id,
      confirmed_at = COALESCE(bookings.confirmed_at, NOW())
    RETURNING *
  `;
  return row;
}

// Atomically claims the right to send confirmation emails, so Stripe retries
// don't send duplicates. Returns true only for the first caller.
async function claimEmailSend(sessionId) {
  const rows = await sql()`
    UPDATE bookings SET emails_sent_at = NOW()
    WHERE stripe_session_id = ${sessionId} AND emails_sent_at IS NULL
    RETURNING id
  `;
  return rows.length > 0;
}

async function releaseEmailSend(sessionId) {
  await sql()`UPDATE bookings SET emails_sent_at = NULL WHERE stripe_session_id = ${sessionId}`;
}

// Records why sending the booking emails failed, so the retry job (and the
// admin panel) can see it.
async function recordEmailFailure(sessionId, message) {
  await sql()`
    UPDATE bookings
    SET emails_sent_at = NULL,
        email_error = ${String(message || 'Unknown error').slice(0, 500)},
        email_attempts = email_attempts + 1
    WHERE stripe_session_id = ${sessionId}
  `;
}

async function clearEmailError(sessionId) {
  await sql()`UPDATE bookings SET email_error = NULL WHERE stripe_session_id = ${sessionId}`;
}

// Confirmed bookings whose emails have not been sent yet (recent ones only,
// with a cap on attempts so a permanent failure doesn't retry forever).
async function listUnsentConfirmed() {
  const rows = await sql()`
    SELECT * FROM bookings
    WHERE status = 'confirmed'
      AND emails_sent_at IS NULL
      AND email_attempts < 50
      AND confirmed_at > NOW() - INTERVAL '7 days'
    ORDER BY confirmed_at
    LIMIT 20
  `;
  return rows;
}

async function markExpired(sessionId) {
  await sql()`
    UPDATE bookings SET status = 'payment_expired'
    WHERE stripe_session_id = ${sessionId} AND status = 'pending_payment'
  `;
}

async function countConfirmed(workshopId) {
  const [row] = await sql()`
    SELECT COUNT(*)::int AS count FROM bookings WHERE workshop_id = ${workshopId} AND status = 'confirmed'
  `;
  return row.count;
}

async function listBookings(workshopId) {
  const rows = workshopId
    ? await sql()`SELECT * FROM bookings WHERE workshop_id = ${workshopId} ORDER BY created_at`
    : await sql()`SELECT * FROM bookings ORDER BY created_at`;
  return rows.map(toApi);
}

const bookingsDb = {
  createPendingBooking,
  confirmBooking,
  claimEmailSend,
  releaseEmailSend,
  recordEmailFailure,
  clearEmailError,
  listUnsentConfirmed,
  markExpired,
  countConfirmed,
  listBookings
};

export default bookingsDb;
