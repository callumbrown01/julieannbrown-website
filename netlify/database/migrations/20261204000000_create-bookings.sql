CREATE TABLE bookings (
  id SERIAL PRIMARY KEY,
  stripe_session_id TEXT NOT NULL UNIQUE,
  workshop_id TEXT NOT NULL,
  workshop_title TEXT,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  stripe_payment_id TEXT,
  emails_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ
);

CREATE INDEX bookings_workshop_id_idx ON bookings (workshop_id);
