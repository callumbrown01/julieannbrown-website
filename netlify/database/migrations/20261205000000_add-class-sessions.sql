-- Each booking is for one specific class (session) of a workshop.
-- class_dates lists every studio day the booking occupies, so a Weekend
-- Workshop booking also uses a seat on that Saturday and Sunday.
ALTER TABLE bookings ADD COLUMN class_id TEXT;
ALTER TABLE bookings ADD COLUMN class_label TEXT;
ALTER TABLE bookings ADD COLUMN class_dates DATE[];

CREATE INDEX bookings_class_id_idx ON bookings (class_id);
