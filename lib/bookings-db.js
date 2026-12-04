// Shared booking storage backed by Netlify Database (Postgres).
// Functions run on read-only, ephemeral file systems, so bookings cannot be
// stored in data/bookings.json at runtime.
const { getDatabase } = require('@netlify/database');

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
    confirmedAt: row.confirmed_at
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

module.exports = {
  createPendingBooking,
  confirmBooking,
  claimEmailSend,
  releaseEmailSend,
  markExpired,
  countConfirmed,
  listBookings
};
