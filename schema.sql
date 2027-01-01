PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS stops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_stop_id INTEGER NOT NULL,
  to_stop_id INTEGER NOT NULL,
  fare INTEGER NOT NULL CHECK (fare >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY(from_stop_id) REFERENCES stops(id),
  FOREIGN KEY(to_stop_id) REFERENCES stops(id),
  UNIQUE(from_stop_id, to_stop_id)
);

CREATE TABLE IF NOT EXISTS seat_blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seat_no INTEGER NOT NULL CHECK (seat_no BETWEEN 1 AND 45),
  travel_date TEXT NOT NULL,
  reason TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(seat_no, travel_date)
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_code TEXT NOT NULL UNIQUE,
  passenger_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  travel_date TEXT NOT NULL,
  from_stop_id INTEGER NOT NULL,
  to_stop_id INTEGER NOT NULL,
  seat_no INTEGER NOT NULL CHECK (seat_no BETWEEN 1 AND 45),
  fare INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(from_stop_id) REFERENCES stops(id),
  FOREIGN KEY(to_stop_id) REFERENCES stops(id)
);

CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(travel_date);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(phone);
CREATE INDEX IF NOT EXISTS idx_blocks_date ON seat_blocks(travel_date);

INSERT OR IGNORE INTO stops(name,sort_order) VALUES
('Karachi',1),('Hyderabad',2),('Sukkur',3),('Rahim Yar Khan',4),
('Multan',5),('Lahore',6),('Rawalpindi',7),('Swabi',8),('Topi',9);

INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,500,1 FROM stops a, stops b WHERE a.name='Karachi' AND b.name='Hyderabad';
INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,1000,2 FROM stops a, stops b WHERE a.name='Hyderabad' AND b.name='Sukkur';
INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,700,3 FROM stops a, stops b WHERE a.name='Sukkur' AND b.name='Rahim Yar Khan';
INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,600,4 FROM stops a, stops b WHERE a.name='Rahim Yar Khan' AND b.name='Multan';
INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,900,5 FROM stops a, stops b WHERE a.name='Multan' AND b.name='Lahore';
INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,1200,6 FROM stops a, stops b WHERE a.name='Lahore' AND b.name='Rawalpindi';
INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,1000,7 FROM stops a, stops b WHERE a.name='Rawalpindi' AND b.name='Swabi';
INSERT OR IGNORE INTO segments(from_stop_id,to_stop_id,fare,sort_order)
SELECT a.id,b.id,600,8 FROM stops a, stops b WHERE a.name='Swabi' AND b.name='Topi';

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_booking_per_seat_date ON bookings(travel_date,seat_no) WHERE status IN ('pending','approved');


-- Waraich Express: Admin Web Push subscriptions
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
