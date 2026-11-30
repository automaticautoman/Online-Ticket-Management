-- ============================================================
-- Sample data for local development and demos.
-- Run after db:setup with: npm run db:seed
-- Demo buyer logins (password for all: password123):
--   ali@example.test, fatima@example.test, hamza@example.test
-- Staff password hashes are placeholders; there is no staff login yet.
-- Times are stored in UTC; 14:00 UTC is 7:00 PM in Pakistan.
-- Booking fees follow the app's rule: 5% of the discounted subtotal.
-- ============================================================

BEGIN;

INSERT INTO staff (full_name, email, password_hash, role) VALUES
  ('Ayesha Admin',     'admin@ticketwala.test',   'x', 'Admin'),
  ('Omar Operations',  'ops@ticketwala.test',     'x', 'Operations'),
  ('Sara Support',     'support@ticketwala.test', 'x', 'Support'),
  ('Bilal Gate',       'gate@ticketwala.test',    'x', 'Gate');

INSERT INTO organizer (organizer_name, contact_email, contact_phone, verified_status) VALUES
  ('Karachi Live Events', 'hello@karachilive.test', '0300-1111111', TRUE),
  ('Lahore Laughs',       'team@lahorelaughs.test', '0300-2222222', TRUE),
  ('New Promoter Co',     'new@promoter.test',      '0300-3333333', FALSE);

INSERT INTO venue (venue_name, city, address, capacity) VALUES
  ('Expo Centre Hall 1', 'Karachi',   'University Road, Gulshan-e-Iqbal', 3000),
  ('Arts Council',       'Karachi',   'M.R. Kayani Road',                 800),
  ('Alhamra Hall',       'Lahore',    'The Mall',                         1200),
  ('Jinnah Convention',  'Islamabad', 'Aga Khan Road',                    2000);

INSERT INTO users (full_name, email, phone, password_hash, city) VALUES
  ('Ali Raza',     'ali@example.test',    '0321-0000001', 'scrypt$5b8167c3d8a7655eb4641e26f08c3a7b$326944292edcf008c6b975633f6e1e9abd917e0c30c5ac76fcf8485a635bcd2b4b79ea8cb964984986afd222adf025bd4677d174bda1346b52d881dbdd54c7b3', 'Karachi'),
  ('Fatima Khan',  'fatima@example.test', '0321-0000002', 'scrypt$5b8167c3d8a7655eb4641e26f08c3a7b$326944292edcf008c6b975633f6e1e9abd917e0c30c5ac76fcf8485a635bcd2b4b79ea8cb964984986afd222adf025bd4677d174bda1346b52d881dbdd54c7b3', 'Karachi'),
  ('Hamza Iqbal',  'hamza@example.test',  '0321-0000003', 'scrypt$5b8167c3d8a7655eb4641e26f08c3a7b$326944292edcf008c6b975633f6e1e9abd917e0c30c5ac76fcf8485a635bcd2b4b79ea8cb964984986afd222adf025bd4677d174bda1346b52d881dbdd54c7b3', 'Lahore');

-- Events 1-4 are used by db/tests/engine_test.sql. Events 5-6 are changed below
-- so My Tickets shows a postponement choice and an automatic refund.
INSERT INTO event (organizer_id, venue_id, title, description, event_type, event_date) VALUES
  (1, 1, 'Coke Studio Live Karachi', 'An evening of live music with the season''s biggest artists, one stage and a full band.', 'Concert',  date_trunc('day', now()) + interval '20 days 14 hours'),
  (1, 2, 'Indie Night at the Council','Local indie bands back to back, from acoustic sets to full electric.',        'Concert',  date_trunc('day', now()) + interval '35 days 14 hours'),
  (2, 3, 'Stand-up Saturday',         'Three comics, one mic, ninety minutes of new material.',                       'Comedy',   date_trunc('day', now()) + interval '10 days 15 hours'),
  (1, 1, 'Karachi Food Festival',     'Street food from across the city, live music and family activities.',          'Festival', date_trunc('day', now()) + interval '45 days 7 hours'),
  (2, 3, 'Lahore Theatre Week: Hamlet','A modern Urdu adaptation of Hamlet by a Lahore repertory company.',           'Theatre',  date_trunc('day', now()) + interval '15 days 14 hours'),
  (1, 2, 'Sufi Night Karachi',        'Qawwali and sufi music under the stars.',                                      'Concert',  date_trunc('day', now()) + interval '8 days 15 hours'),
  (2, 4, 'Pottery Workshop',          'A hands-on beginner pottery class. All materials included.',                   'Workshop', date_trunc('day', now()) + interval '12 days 6 hours'),
  (2, 4, 'Islamabad Comedy Club',     'Stand-up showcase featuring the capital''s best new comics.',                  'Comedy',   date_trunc('day', now()) + interval '25 days 15 hours');

INSERT INTO ticket_category (event_id, category_name, price, quantity_total) VALUES
  (1, 'Standard', 3500, 500), (1, 'VIP', 9000, 50),
  (2, 'Standard', 1500, 200),
  (3, 'Standard', 2000, 300), (3, 'Group of Two', 3500, 100),
  (4, 'Day Pass', 1000, 1000),
  (5, 'Standard', 2500, 300), (5, 'Front Row', 5000, 40),
  (6, 'General', 2000, 400), (6, 'VIP', 6000, 60),
  (7, 'Seat', 4500, 20),
  (8, 'Standard', 1800, 250);

UPDATE event SET approved_by = 1;  -- Admin approves all sample events

INSERT INTO discount_code (code, discount_percent, valid_until) VALUES
  ('WELCOME10', 10, now() + interval '60 days');

-- Ali buys 2 Standard + 1 VIP for event 1, using WELCOME10.
INSERT INTO orders (user_id, event_id, discount_code_id, booking_fee) VALUES (1, 1, 1, 720);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (1, 1, 2), (1, 2, 1);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 1, 'JazzCash', total_amount, 'JC-0001', 'Successful' FROM orders WHERE order_id = 1;

-- Fatima buys 1 Standard for event 1, first attempt fails, second succeeds.
INSERT INTO orders (user_id, event_id, booking_fee) VALUES (2, 1, 175);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (2, 1, 1);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 2, 'Card', total_amount, 'CARD-0001', 'Failed' FROM orders WHERE order_id = 2;
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 2, 'Easypaisa', total_amount, 'EP-0001', 'Successful' FROM orders WHERE order_id = 2;

-- Hamza buys 2 Standard for event 3 in Lahore.
INSERT INTO orders (user_id, event_id, booking_fee) VALUES (3, 3, 200);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (3, 4, 2);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 3, 'Google Pay', total_amount, 'GP-0001', 'Successful' FROM orders WHERE order_id = 3;

-- Ali buys 2 Standard for event 5 (Hamlet) and 1 VIP for event 6 (Sufi Night).
INSERT INTO orders (user_id, event_id, booking_fee) VALUES (1, 5, 250);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (4, 7, 2);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 4, 'Card', total_amount, 'CARD-0002', 'Successful' FROM orders WHERE order_id = 4;

INSERT INTO orders (user_id, event_id, booking_fee) VALUES (1, 6, 300);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (5, 10, 1);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 5, 'JazzCash', total_amount, 'JC-0002', 'Successful' FROM orders WHERE order_id = 5;

-- The organizer postpones Hamlet and cancels Sufi Night: this runs the refund engine.
SELECT change_event_status(5, 'Postponed', date_trunc('day', now()) + interval '30 days 14 hours', 2, NULL, 'Lead actor unwell');
SELECT change_event_status(6, 'Cancelled', NULL, 1, NULL, 'Venue unavailable due to weather');

COMMIT;
