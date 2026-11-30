-- ============================================================
-- Sample data for local development and demos.
-- Run after db:setup with: npm run db:seed
-- Passwords are placeholders, not real hashes.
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
  ('Ali Raza',     'ali@example.test',    '0321-0000001', 'x', 'Karachi'),
  ('Fatima Khan',  'fatima@example.test', '0321-0000002', 'x', 'Karachi'),
  ('Hamza Iqbal',  'hamza@example.test',  '0321-0000003', 'x', 'Lahore');

INSERT INTO event (organizer_id, venue_id, title, description, event_type, event_date) VALUES
  (1, 1, 'Coke Studio Live Karachi', 'An evening of live music.',          'Concert',  now() + interval '20 days'),
  (1, 2, 'Indie Night at the Council','Local bands, one stage.',           'Concert',  now() + interval '35 days'),
  (2, 3, 'Stand-up Saturday',         'Three comics, one mic.',            'Comedy',   now() + interval '10 days'),
  (1, 1, 'Karachi Food Festival',     'Street food from across the city.', 'Festival', now() + interval '45 days');

INSERT INTO ticket_category (event_id, category_name, price, quantity_total) VALUES
  (1, 'Standard', 3500, 500), (1, 'VIP', 9000, 50),
  (2, 'Standard', 1500, 200),
  (3, 'Standard', 2000, 300), (3, 'Group of Two', 3500, 100),
  (4, 'Day Pass', 1000, 1000);

UPDATE event SET approved_by = 1;  -- Admin approves all sample events

INSERT INTO discount_code (code, discount_percent, valid_until) VALUES
  ('WELCOME10', 10, now() + interval '60 days');

-- Ali buys 2 Standard + 1 VIP for event 1, using WELCOME10.
INSERT INTO orders (user_id, event_id, discount_code_id, booking_fee) VALUES (1, 1, 1, 250);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (1, 1, 2), (1, 2, 1);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 1, 'JazzCash', total_amount, 'JC-0001', 'Successful' FROM orders WHERE order_id = 1;

-- Fatima buys 1 Standard for event 1, first attempt fails, second succeeds.
INSERT INTO orders (user_id, event_id, booking_fee) VALUES (2, 1, 150);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (2, 1, 1);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 2, 'Card', total_amount, 'CARD-0001', 'Failed' FROM orders WHERE order_id = 2;
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 2, 'Easypaisa', total_amount, 'EP-0001', 'Successful' FROM orders WHERE order_id = 2;

-- Hamza buys 2 Standard for event 3 in Lahore.
INSERT INTO orders (user_id, event_id, booking_fee) VALUES (3, 3, 150);
INSERT INTO order_item (order_id, category_id, quantity) VALUES (3, 4, 2);
INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
SELECT 3, 'Google Pay', total_amount, 'GP-0001', 'Successful' FROM orders WHERE order_id = 3;

COMMIT;
