-- ============================================================
-- 001: test accounts for simulating postponed and cancelled events
--
-- Adds an Admin staff login (for /admin) and a buyer login that holds paid
-- tickets on three "Test:" events. The Admin postpones or cancels those events
-- through change_event_status(); the buyer then sees the notifications, the
-- keep/refund choice and the automatic refund on My Tickets.
--
--   Admin console:  testadmin@ticketwala.test / password123  ->  /admin/login
--   Buyer:          tester@example.test       / password123  ->  /login
--
-- Safe to run more than once. Applied by `npm run db:migrate`.
-- ============================================================

-- Same scrypt hash as the seed's demo buyers (password123).
INSERT INTO staff (full_name, email, password_hash, role) VALUES
  ('Test Admin', 'testadmin@ticketwala.test',
   'scrypt$5b8167c3d8a7655eb4641e26f08c3a7b$326944292edcf008c6b975633f6e1e9abd917e0c30c5ac76fcf8485a635bcd2b4b79ea8cb964984986afd222adf025bd4677d174bda1346b52d881dbdd54c7b3',
   'Admin')
ON CONFLICT (email) DO NOTHING;

INSERT INTO users (full_name, email, phone, password_hash, city) VALUES
  ('Test Buyer', 'tester@example.test', '0321-0000099',
   'scrypt$5b8167c3d8a7655eb4641e26f08c3a7b$326944292edcf008c6b975633f6e1e9abd917e0c30c5ac76fcf8485a635bcd2b4b79ea8cb964984986afd222adf025bd4677d174bda1346b52d881dbdd54c7b3',
   'Karachi')
ON CONFLICT (email) DO NOTHING;

INSERT INTO organizer (organizer_name, contact_email, contact_phone, verified_status) VALUES
  ('Test Promotions', 'events@testpromotions.test', '0300-9999999', TRUE)
ON CONFLICT (contact_email) DO NOTHING;

INSERT INTO venue (venue_name, city, address, capacity)
SELECT 'Test Hall', 'Karachi', 'Shahrah-e-Faisal', 1000
 WHERE NOT EXISTS (SELECT 1 FROM venue WHERE venue_name = 'Test Hall');

-- Creates three new Scheduled events from Test Promotions, approved by Test Admin,
-- and has Test Buyer pay for tickets on each. Returns how many events it made.
-- Called once below, and again from the /admin "Create fresh test events" button,
-- because a cancelled event can never be changed back.
CREATE OR REPLACE FUNCTION create_status_test_events() RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  v_org   INT;
  v_venue INT;
  v_admin INT;
  v_user  INT;
  v_event INT;
  v_cat1  INT;
  v_cat2  INT;
  v_order INT;
  v_n     INT := 0;
  r       RECORD;
BEGIN
  SELECT organizer_id INTO v_org FROM organizer WHERE contact_email = 'events@testpromotions.test';
  SELECT venue_id INTO v_venue FROM venue WHERE venue_name = 'Test Hall' ORDER BY venue_id LIMIT 1;
  SELECT staff_id INTO v_admin FROM staff WHERE email = 'testadmin@ticketwala.test';
  SELECT user_id INTO v_user FROM users WHERE email = 'tester@example.test';
  IF v_org IS NULL OR v_venue IS NULL OR v_admin IS NULL OR v_user IS NULL THEN
    RAISE EXCEPTION 'Test accounts are missing; run migration 001 first';
  END IF;

  FOR r IN
    SELECT * FROM (VALUES
      ('Test: Rooftop Jazz Night', 'Concert', 'Live jazz trio on the rooftop. Use this one to try a postponement.', 9,  'Standard', 3000, 2, 'VIP', 7000, 1),
      ('Test: Comedy Open Mic',    'Comedy',  'Ten new comics, five minutes each. Use this one to try a cancellation.', 14, 'Standard', 1500, 2, 'Front Row', 2500, 1),
      ('Test: Weekend Food Fair',  'Festival','Food stalls and live music. A spare event for any test you like.',     21, 'Day Pass', 800, 3, 'Family Pass', 2500, 1)
    ) AS t(title, event_type, description, days, cat1, price1, qty1, cat2, price2, qty2)
  LOOP
    INSERT INTO event (organizer_id, venue_id, title, description, event_type, event_date)
    VALUES (v_org, v_venue, r.title, r.description, r.event_type,
            date_trunc('day', now()) + make_interval(days => r.days, hours => 14))  -- 7 PM PKT
    RETURNING event_id INTO v_event;

    INSERT INTO ticket_category (event_id, category_name, price, quantity_total)
    VALUES (v_event, r.cat1, r.price1, 200) RETURNING category_id INTO v_cat1;
    INSERT INTO ticket_category (event_id, category_name, price, quantity_total)
    VALUES (v_event, r.cat2, r.price2, 40) RETURNING category_id INTO v_cat2;

    UPDATE event SET approved_by = v_admin WHERE event_id = v_event;

    -- Same steps as checkout: Pending order, items, 5% booking fee, successful payment.
    INSERT INTO orders (user_id, event_id) VALUES (v_user, v_event) RETURNING order_id INTO v_order;
    INSERT INTO order_item (order_id, category_id, quantity) VALUES (v_order, v_cat1, r.qty1), (v_order, v_cat2, r.qty2);
    UPDATE orders SET booking_fee = round((subtotal - discount_amount) * 0.05) WHERE order_id = v_order;
    INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
    SELECT v_order, 'Card', total_amount, 'TEST-' || v_order, 'Successful' FROM orders WHERE order_id = v_order;

    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END $$;

-- First batch, only if Test Buyer has no test-event orders yet.
SELECT create_status_test_events()
 WHERE NOT EXISTS (
   SELECT 1 FROM orders o
     JOIN event e ON e.event_id = o.event_id
     JOIN organizer g ON g.organizer_id = e.organizer_id
    WHERE g.contact_email = 'events@testpromotions.test');
