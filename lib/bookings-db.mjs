// Shared booking storage backed by Netlify Database (Postgres).
// Functions run on read-only, ephemeral file systems, so bookings cannot be
// stored in data/bookings.json at runtime.
import { getDatabase } from '@netlify/database';

let db;
function conn() {
  if (!db) db = getDatabase();
  return db;
}
function sql() {
  return conn().sql;
}

// A pending checkout holds its seat for this long (Stripe sessions are
// created with a 30 minute expiry, plus a small buffer).
const PENDING_HOLD_MINUTES = 35;

// Seats that count against capacity: paid bookings plus checkouts still in
// progress.
const SEAT_FILTER = `(status = 'confirmed' OR (status = 'pending_payment' AND created_at > NOW() - INTERVAL '${PENDING_HOLD_MINUTES} minutes'))`;

function formatDate(d) {
  if (typeof d === 'string') return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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
    emailError: row.email_error,
    classId: row.class_id,
    classLabel: row.class_label,
    classDates: (row.class_dates || []).map(formatDate)
  };
}

async function createPendingBooking({ sessionId, workshopId, workshopTitle, name, email, phone }) {
  await sql()`
    INSERT INTO bookings (stripe_session_id, workshop_id, workshop_title, name, email, phone, status)
    VALUES (${sessionId}, ${workshopId}, ${workshopTitle}, ${name}, ${email}, ${phone || null}, 'pending_payment')
    ON CONFLICT (stripe_session_id) DO NOTHING
  `;
}

// Seats taken per studio day, keyed by "YYYY-MM-DD".
async function seatsTakenByDate() {
  const { rows } = await conn().pool.query(`
    SELECT to_char(d, 'YYYY-MM-DD') AS day, COUNT(*)::int AS taken
    FROM bookings, unnest(class_dates) AS d
    WHERE ${SEAT_FILTER}
    GROUP BY d
  `);
  const taken = {};
  for (const r of rows) taken[r.day] = r.taken;
  return taken;
}

// Reserves a seat in a class while a Stripe checkout is created. Runs under a
// database lock so two people can't take the last seat at the same time.
// `createCheckout` is only called when there is room; it must return the
// Stripe session. Returns { full: true } when the class has no seats left.
async function reserveSeat({ dates, capacity, workshopId, workshopTitle, classId, classLabel, name, email, phone }, createCheckout) {
  const client = await conn().pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(4242001)');
    const { rows } = await client.query(
      `SELECT COALESCE(MAX(taken), 0)::int AS taken FROM (
         SELECT COUNT(*) AS taken
         FROM bookings, unnest(class_dates) AS d
         WHERE ${SEAT_FILTER} AND d = ANY($1::date[])
         GROUP BY d
       ) t`,
      [dates]
    );
    if (rows[0].taken >= capacity) {
      await client.query('ROLLBACK');
      return { full: true };
    }
    const session = await createCheckout();
    await client.query(
      `INSERT INTO bookings (stripe_session_id, workshop_id, workshop_title, name, email, phone, status, class_id, class_label, class_dates)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending_payment', $7, $8, $9::date[])
       ON CONFLICT (stripe_session_id) DO NOTHING`,
      [session.id, workshopId, workshopTitle, name, email, phone || null, classId, classLabel, dates]
    );
    await client.query('COMMIT');
    return { full: false, session };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Marks a booking confirmed (creating it if the pending row is missing).
async function confirmBooking({ sessionId, workshopId, workshopTitle, name, email, paymentId, classId, classLabel, classDates }) {
  const { rows } = await conn().pool.query(
    `INSERT INTO bookings (stripe_session_id, workshop_id, workshop_title, name, email, status, stripe_payment_id, confirmed_at, class_id, class_label, class_dates)
     VALUES ($1, $2, $3, $4, $5, 'confirmed', $6, NOW(), $7, $8, $9::date[])
     ON CONFLICT (stripe_session_id) DO UPDATE SET
       status = 'confirmed',
       stripe_payment_id = EXCLUDED.stripe_payment_id,
       confirmed_at = COALESCE(bookings.confirmed_at, NOW()),
       class_id = COALESCE(bookings.class_id, EXCLUDED.class_id),
       class_label = COALESCE(bookings.class_label, EXCLUDED.class_label),
       class_dates = COALESCE(bookings.class_dates, EXCLUDED.class_dates)
     RETURNING *`,
    [sessionId, workshopId, workshopTitle, name, email, paymentId, classId || null, classLabel || null, classDates && classDates.length ? classDates : null]
  );
  return rows[0];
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

// Confirmed participants in a class (or the whole workshop if no class given).
async function countConfirmed(workshopId, classId) {
  const [row] = classId
    ? await sql()`
        SELECT COUNT(*)::int AS count FROM bookings
        WHERE workshop_id = ${workshopId} AND class_id = ${classId} AND status = 'confirmed'
      `
    : await sql()`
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
  reserveSeat,
  seatsTakenByDate,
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
