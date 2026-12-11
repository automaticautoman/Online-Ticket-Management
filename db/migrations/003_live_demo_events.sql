-- ============================================================
-- 003: two fresh events for a live postpone/cancel demo
--
-- Adds two new Scheduled events from Test Promotions, approved by Test Admin,
-- with paid tickets for tester@example.test. Being the newest open events,
-- they sit at the top of /admin. Postpone one and cancel the other there,
-- and tester@example.test's My Tickets updates on its next refresh.
-- ============================================================

DO $$
DECLARE
  v_org   INT;
  v_venue INT;
  v_admin INT;
  v_user  INT;
  v_event INT;
  v_cat1  INT;
  v_cat2  INT;
  v_order INT;
  r       RECORD;
BEGIN
  SELECT organizer_id INTO v_org FROM organizer WHERE contact_email = 'events@testpromotions.test';
  SELECT venue_id INTO v_venue FROM venue WHERE venue_name = 'Test Hall' ORDER BY venue_id LIMIT 1;
  SELECT staff_id INTO v_admin FROM staff WHERE email = 'testadmin@ticketwala.test';
  SELECT user_id INTO v_user FROM users WHERE email = 'tester@example.test';

  -- Inserted in this order so the "postpone" event ends up first (highest id) in the console.
  FOR r IN
    SELECT * FROM (VALUES
      ('Demo: Qawwali Night (cancel me)', 'Concert',
       'Live demo event. Cancel it in the Admin console and watch the automatic refund appear on My Tickets.', 16,
       'Standard', 2000, 2, 'VIP', 5000, 1),
      ('Demo: Indie Rock Live (postpone me)', 'Concert',
       'Live demo event. Postpone it in the Admin console and watch the keep or refund choice appear on My Tickets.', 18,
       'Standard', 2500, 2, 'VIP', 6000, 1)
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

    INSERT INTO orders (user_id, event_id) VALUES (v_user, v_event) RETURNING order_id INTO v_order;
    INSERT INTO order_item (order_id, category_id, quantity) VALUES (v_order, v_cat1, r.qty1), (v_order, v_cat2, r.qty2);
    UPDATE orders SET booking_fee = round((subtotal - discount_amount) * 0.05) WHERE order_id = v_order;
    INSERT INTO payment (order_id, payment_method, amount, gateway_reference, payment_status)
    SELECT v_order, 'Card', total_amount, 'DEMO-' || v_order, 'Successful' FROM orders WHERE order_id = v_order;
  END LOOP;
END $$;
