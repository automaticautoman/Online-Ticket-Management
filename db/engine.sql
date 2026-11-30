-- ============================================================
-- Ticketwala Extended: integrity triggers, refund engine, views
-- Run after db/schema.sql (npm run db:setup does both).
-- ============================================================
-- Assumptions not fixed by the Milestone 1 report are marked ASSUMPTION.
-- ============================================================

BEGIN;

-- ============================================================
-- Helpers
-- ============================================================

CREATE OR REPLACE FUNCTION assert_staff_role(p_staff_id INT, p_roles TEXT[])
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF p_staff_id IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM staff
                 WHERE staff_id = p_staff_id AND is_active AND role = ANY (p_roles)) THEN
    RAISE EXCEPTION 'Staff % must be an active % account', p_staff_id, array_to_string(p_roles, '/');
  END IF;
END $$;

-- ============================================================
-- Events: verification, approval, controlled status changes
-- ============================================================

CREATE OR REPLACE FUNCTION trg_event_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- BR-03: only verified organizers can list events.
  IF TG_OP = 'INSERT' THEN
    IF NOT (SELECT verified_status FROM organizer WHERE organizer_id = NEW.organizer_id) THEN
      RAISE EXCEPTION 'Organizer % is not verified', NEW.organizer_id;
    END IF;
    IF NEW.status <> 'Scheduled' THEN
      RAISE EXCEPTION 'New events start as Scheduled';
    END IF;
  END IF;

  -- BR-06 / BR-07: approval is by an Admin, and needs at least one ticket category.
  IF NEW.approved_by IS NOT NULL AND
     (TG_OP = 'INSERT' OR NEW.approved_by IS DISTINCT FROM OLD.approved_by) THEN
    PERFORM assert_staff_role(NEW.approved_by, ARRAY['Admin']);
    IF NOT EXISTS (SELECT 1 FROM ticket_category WHERE event_id = NEW.event_id) THEN
      RAISE EXCEPTION 'Event % needs at least one ticket category before approval', NEW.event_id;
    END IF;
  END IF;

  -- BR-09 / BR-11: status may only change through change_event_status(), which logs it.
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status
     AND coalesce(current_setting('ticketwala.status_change', true), '') <> 'on' THEN
    RAISE EXCEPTION 'Use change_event_status() to change an event''s status';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER event_guard BEFORE INSERT OR UPDATE ON event
  FOR EACH ROW EXECUTE FUNCTION trg_event_guard();

-- BR-11: the status log is append-only.
CREATE OR REPLACE FUNCTION trg_status_log_append_only() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'event_status_log is append-only';
END $$;

CREATE TRIGGER status_log_no_update BEFORE UPDATE OR DELETE ON event_status_log
  FOR EACH ROW EXECUTE FUNCTION trg_status_log_append_only();

-- BR-09: the actor must be the event's own organizer or an Admin.
CREATE OR REPLACE FUNCTION trg_status_log_actor() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.organizer_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM event WHERE event_id = NEW.event_id AND organizer_id = NEW.organizer_id) THEN
    RAISE EXCEPTION 'Organizer % does not own event %', NEW.organizer_id, NEW.event_id;
  END IF;
  PERFORM assert_staff_role(NEW.staff_id, ARRAY['Admin']);
  RETURN NEW;
END $$;

CREATE TRIGGER status_log_actor BEFORE INSERT ON event_status_log
  FOR EACH ROW EXECUTE FUNCTION trg_status_log_actor();

-- The one entry point for status changes. Exactly one of p_organizer_id / p_staff_id.
CREATE OR REPLACE FUNCTION change_event_status(
  p_event_id     INT,
  p_new_status   VARCHAR,
  p_new_date     TIMESTAMPTZ DEFAULT NULL,
  p_organizer_id INT DEFAULT NULL,
  p_staff_id     INT DEFAULT NULL,
  p_reason       TEXT DEFAULT NULL
) RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  v_old    VARCHAR;
  v_log_id INT;
BEGIN
  SELECT status INTO v_old FROM event WHERE event_id = p_event_id FOR UPDATE;
  IF v_old IS NULL THEN RAISE EXCEPTION 'Event % not found', p_event_id; END IF;
  IF v_old IN ('Cancelled', 'Completed') THEN
    RAISE EXCEPTION 'Event % is already % and cannot change', p_event_id, v_old;
  END IF;
  IF v_old = p_new_status AND p_new_status <> 'Postponed' THEN
    RAISE EXCEPTION 'Event % is already %', p_event_id, v_old;
  END IF;

  PERFORM set_config('ticketwala.status_change', 'on', true);
  UPDATE event
     SET status   = p_new_status,
         new_date = CASE WHEN p_new_status = 'Postponed' THEN p_new_date ELSE new_date END
   WHERE event_id = p_event_id;
  PERFORM set_config('ticketwala.status_change', 'off', true);

  -- Inserting the log row fires the engine (trg_refund_engine).
  INSERT INTO event_status_log (event_id, old_status, new_status, organizer_id, staff_id, reason)
  VALUES (p_event_id, v_old, p_new_status, p_organizer_id, p_staff_id, p_reason)
  RETURNING log_id INTO v_log_id;
  RETURN v_log_id;
END $$;

-- ============================================================
-- Orders: purchase rules, inventory, totals
-- ============================================================

CREATE OR REPLACE FUNCTION trg_orders_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_event event%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO v_event FROM event WHERE event_id = NEW.event_id;
    -- BR-06 / BR-12: only approved, Scheduled events can be bought.
    IF v_event.status <> 'Scheduled' OR v_event.approved_by IS NULL THEN
      RAISE EXCEPTION 'Event % is not open for sale', NEW.event_id;
    END IF;
    IF NEW.order_status <> 'Pending' THEN
      RAISE EXCEPTION 'New orders start as Pending';
    END IF;
    NEW.subtotal := 0;          -- filled in as order items are added
    NEW.discount_amount := 0;
  END IF;

  -- BR-16: the total is always derived, never typed in.
  NEW.total_amount := NEW.subtotal - NEW.discount_amount + NEW.booking_fee;

  -- BR-24: a discount code must be valid when it is applied.
  IF NEW.discount_code_id IS NOT NULL AND
     (TG_OP = 'INSERT' OR NEW.discount_code_id IS DISTINCT FROM OLD.discount_code_id) THEN
    IF NOT EXISTS (SELECT 1 FROM discount_code
                   WHERE code_id = NEW.discount_code_id AND is_active AND valid_until > now()) THEN
      RAISE EXCEPTION 'Discount code is not valid';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.order_status IS DISTINCT FROM OLD.order_status THEN
    IF NOT (   (OLD.order_status = 'Pending'   AND NEW.order_status IN ('Confirmed', 'Failed'))
            OR (OLD.order_status = 'Confirmed' AND NEW.order_status = 'Refunded')) THEN
      RAISE EXCEPTION 'Order cannot move from % to %', OLD.order_status, NEW.order_status;
    END IF;
    -- BR-22: a failed order releases its reserved tickets.
    IF NEW.order_status = 'Failed' THEN
      UPDATE ticket_category c
         SET quantity_sold = c.quantity_sold - oi.quantity
        FROM order_item oi
       WHERE oi.order_id = NEW.order_id AND oi.category_id = c.category_id;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER orders_guard BEFORE INSERT OR UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION trg_orders_guard();

-- BR-14 / BR-15 / BR-08: same-event category, price captured, stock reserved.
CREATE OR REPLACE FUNCTION trg_order_item_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_cat   ticket_category%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM orders WHERE order_id = NEW.order_id;
  SELECT * INTO v_cat FROM ticket_category WHERE category_id = NEW.category_id FOR UPDATE;
  IF v_order.order_status <> 'Pending' THEN
    RAISE EXCEPTION 'Items can only be added to a Pending order';
  END IF;
  IF v_cat.event_id <> v_order.event_id THEN
    RAISE EXCEPTION 'Category % is not part of event %', NEW.category_id, v_order.event_id;
  END IF;
  NEW.unit_price := coalesce(NEW.unit_price, v_cat.price);
  -- The no_overselling CHECK rejects this if stock runs out.
  UPDATE ticket_category SET quantity_sold = quantity_sold + NEW.quantity
   WHERE category_id = NEW.category_id;
  RETURN NEW;
END $$;

CREATE TRIGGER order_item_guard BEFORE INSERT ON order_item
  FOR EACH ROW EXECUTE FUNCTION trg_order_item_guard();

CREATE OR REPLACE FUNCTION trg_order_item_freeze() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Order items cannot be changed after they are added';
END $$;

CREATE TRIGGER order_item_freeze BEFORE UPDATE ON order_item
  FOR EACH ROW EXECUTE FUNCTION trg_order_item_freeze();

-- BR-16: keep subtotal, discount and total in step with the items.
CREATE OR REPLACE FUNCTION recalc_order_totals(p_order_id INT) RETURNS VOID LANGUAGE sql AS $$
  UPDATE orders o
     SET subtotal        = t.subtotal,
         discount_amount = t.discount   -- total_amount is derived by trg_orders_guard
    FROM (
      SELECT s.subtotal,
             round(s.subtotal * coalesce(dc.discount_percent, 0) / 100, 2) AS discount
        FROM (SELECT coalesce(sum(quantity * unit_price), 0) AS subtotal
                FROM order_item WHERE order_id = p_order_id) s
        LEFT JOIN orders o2 ON o2.order_id = p_order_id
        LEFT JOIN discount_code dc ON dc.code_id = o2.discount_code_id
    ) t
   WHERE o.order_id = p_order_id;
$$;

CREATE OR REPLACE FUNCTION trg_order_item_totals() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM recalc_order_totals(NEW.order_id);
  RETURN NULL;
END $$;

CREATE TRIGGER order_item_totals AFTER INSERT ON order_item
  FOR EACH ROW EXECUTE FUNCTION trg_order_item_totals();

-- ============================================================
-- Payments: confirm the order and issue tickets
-- ============================================================

CREATE OR REPLACE FUNCTION trg_payment_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.payment_status = 'Successful' THEN
    NEW.paid_at := coalesce(NEW.paid_at, now());
    IF NEW.amount <> (SELECT total_amount FROM orders WHERE order_id = NEW.order_id) THEN
      RAISE EXCEPTION 'Payment amount does not match the order total';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.payment_status <> 'Pending' AND NEW.payment_status <> OLD.payment_status THEN
    RAISE EXCEPTION 'A % payment cannot change status', OLD.payment_status;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER payment_guard BEFORE INSERT OR UPDATE ON payment
  FOR EACH ROW EXECUTE FUNCTION trg_payment_guard();

-- BR-17 / BR-18: on success, confirm the order and issue one QR ticket per unit.
CREATE OR REPLACE FUNCTION trg_payment_success() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.payment_status = 'Successful' AND
     (TG_OP = 'INSERT' OR OLD.payment_status <> 'Successful') THEN
    UPDATE orders SET order_status = 'Confirmed' WHERE order_id = NEW.order_id;
    INSERT INTO ticket (order_item_id, qr_code)
    SELECT oi.order_item_id, 'TW-' || replace(gen_random_uuid()::text, '-', '')
      FROM order_item oi
      CROSS JOIN LATERAL generate_series(1, oi.quantity)
     WHERE oi.order_id = NEW.order_id;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER payment_success AFTER INSERT OR UPDATE ON payment
  FOR EACH ROW EXECUTE FUNCTION trg_payment_success();

-- ============================================================
-- Venue entry
-- ============================================================

-- BR-25 / BR-26: the database decides the scan result.
CREATE OR REPLACE FUNCTION trg_ticket_scan_result() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_valid  BOOLEAN;
  v_status VARCHAR;
BEGIN
  PERFORM assert_staff_role(NEW.staff_id, ARRAY['Gate']);
  SELECT t.is_valid, e.status INTO v_valid, v_status
    FROM ticket t
    JOIN order_item oi ON oi.order_item_id = t.order_item_id
    JOIN orders o      ON o.order_id = oi.order_id
    JOIN event e       ON e.event_id = o.event_id
   WHERE t.ticket_id = NEW.ticket_id;

  IF NOT v_valid OR v_status = 'Cancelled' THEN
    NEW.scan_result := 'Invalid';
  ELSIF EXISTS (SELECT 1 FROM ticket_scan
                WHERE ticket_id = NEW.ticket_id AND scan_result = 'Accepted') THEN
    NEW.scan_result := 'Duplicate';
  ELSE
    NEW.scan_result := 'Accepted';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER ticket_scan_result BEFORE INSERT ON ticket_scan
  FOR EACH ROW EXECUTE FUNCTION trg_ticket_scan_result();

-- ============================================================
-- Refund engine
-- ============================================================

-- ASSUMPTION: apology code for affected users is 10% off, valid 14 days.
CREATE OR REPLACE FUNCTION generate_recommendations(p_source_event_id INT, p_limit INT DEFAULT 3)
RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  v_code_id INT;
  v_count   INT;
BEGIN
  INSERT INTO discount_code (code, discount_percent, valid_until)
  VALUES ('SORRY' || p_source_event_id || upper(substr(md5(random()::text), 1, 4)),
          10, now() + interval '14 days')
  RETURNING code_id INTO v_code_id;

  -- BR-37: same city (through the venue) and same event type.
  INSERT INTO recommendation (user_id, source_event_id, recommended_event_id, discount_code_id)
  SELECT u.user_id, p_source_event_id, r.event_id, v_code_id
    FROM (SELECT DISTINCT user_id FROM orders
           WHERE event_id = p_source_event_id AND order_status IN ('Confirmed', 'Refunded')) u
   CROSS JOIN LATERAL (
     SELECT e2.event_id
       FROM event src
       JOIN venue vs ON vs.venue_id = src.venue_id
       JOIN event e2 ON e2.event_type = src.event_type AND e2.event_id <> src.event_id
       JOIN venue v2 ON v2.venue_id = e2.venue_id AND v2.city = vs.city
      WHERE src.event_id = p_source_event_id
        AND e2.status = 'Scheduled' AND e2.approved_by IS NOT NULL AND e2.event_date > now()
        -- skip events the user already has tickets for
        AND NOT EXISTS (SELECT 1 FROM orders ou
                         WHERE ou.user_id = u.user_id AND ou.event_id = e2.event_id
                           AND ou.order_status = 'Confirmed')
      ORDER BY e2.event_date
      LIMIT p_limit
   ) r
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

-- Fires on every status log insert (the report's "trigger source").
CREATE OR REPLACE FUNCTION trg_refund_engine() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_event event%ROWTYPE;
  v_msg   TEXT;
BEGIN
  IF NEW.new_status NOT IN ('Cancelled', 'Postponed') THEN RETURN NULL; END IF;
  SELECT * INTO v_event FROM event WHERE event_id = NEW.event_id;

  v_msg := CASE NEW.new_status
    WHEN 'Cancelled' THEN format('%s has been cancelled. A full refund with no fee has been started for your order.', v_event.title)
    ELSE format('%s has been postponed to %s. Keep your ticket or take a full refund within 7 days.',
                v_event.title, to_char(v_event.new_date AT TIME ZONE 'Asia/Karachi', 'FMDD Mon YYYY, FMHH12:MI AM'))
  END;

  -- BR-30: notify every affected ticket holder on all three channels.
  INSERT INTO notification (user_id, event_id, channel, message_body)
  SELECT u.user_id, NEW.event_id, ch, v_msg
    FROM (SELECT DISTINCT user_id FROM orders
           WHERE event_id = NEW.event_id AND order_status = 'Confirmed') u
   CROSS JOIN unnest(ARRAY['App', 'SMS', 'Email']) AS ch;

  IF NEW.new_status = 'Cancelled' THEN
    -- BR-28 / BR-31 / BR-32: full automatic refund, once per order, no fee.
    INSERT INTO refund_request (order_id, trigger_type, refund_amount, fee_deducted)
    SELECT order_id, 'Auto-Cancel', total_amount, 0
      FROM orders
     WHERE event_id = NEW.event_id AND order_status = 'Confirmed'
    ON CONFLICT (order_id) DO NOTHING;
  ELSE
    -- BR-29: one pending choice per affected user. A repeat postponement asks again.
    INSERT INTO user_event_choice (user_id, event_id)
    SELECT DISTINCT user_id, NEW.event_id
      FROM orders WHERE event_id = NEW.event_id AND order_status = 'Confirmed'
    ON CONFLICT (user_id, event_id) DO UPDATE
      SET choice = NULL, chosen_at = NULL
      WHERE user_event_choice.choice = 'Keep';
  END IF;

  PERFORM generate_recommendations(NEW.event_id);
  RETURN NULL;
END $$;

CREATE TRIGGER refund_engine AFTER INSERT ON event_status_log
  FOR EACH ROW EXECUTE FUNCTION trg_refund_engine();

-- A user's Refund choice on a postponed event creates their refunds.
CREATE OR REPLACE FUNCTION trg_choice_made() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.choice = 'Refund' AND NEW.choice IS DISTINCT FROM 'Refund' THEN
    RAISE EXCEPTION 'A refund choice cannot be changed';
  END IF;
  IF NEW.choice IS NOT NULL AND NEW.chosen_at IS NULL THEN
    NEW.chosen_at := now();
  END IF;
  IF NEW.choice = 'Refund' AND OLD.choice IS DISTINCT FROM 'Refund' THEN
    INSERT INTO refund_request (order_id, trigger_type, refund_amount, fee_deducted)
    SELECT order_id, 'User-Choice', total_amount, 0
      FROM orders
     WHERE event_id = NEW.event_id AND user_id = NEW.user_id AND order_status = 'Confirmed'
    ON CONFLICT (order_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER choice_made BEFORE UPDATE ON user_event_choice
  FOR EACH ROW EXECUTE FUNCTION trg_choice_made();

-- BR-35 / BR-36: void tickets as soon as a refund starts; return stock for postponements.
CREATE OR REPLACE FUNCTION trg_refund_started() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE ticket t SET is_valid = FALSE
    FROM order_item oi
   WHERE oi.order_item_id = t.order_item_id AND oi.order_id = NEW.order_id;

  IF NEW.trigger_type = 'User-Choice' THEN
    UPDATE ticket_category c
       SET quantity_sold = c.quantity_sold - oi.quantity
      FROM order_item oi
     WHERE oi.order_id = NEW.order_id AND oi.category_id = c.category_id;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER refund_started AFTER INSERT ON refund_request
  FOR EACH ROW EXECUTE FUNCTION trg_refund_started();

-- Refund lifecycle: stamp completion, mark the order Refunded, staff resolve failures.
CREATE OR REPLACE FUNCTION trg_refund_status() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'Completed' AND NEW.status <> 'Completed' THEN
    RAISE EXCEPTION 'A completed refund cannot change status';
  END IF;
  PERFORM assert_staff_role(NEW.handled_by, ARRAY['Operations', 'Admin']);
  IF NEW.status = 'Completed' AND OLD.status <> 'Completed' THEN
    NEW.completed_at := coalesce(NEW.completed_at, now());
    NEW.failure_reason := NULL;
    UPDATE orders SET order_status = 'Refunded' WHERE order_id = NEW.order_id;
  END IF;
  IF NEW.status <> 'Failed' THEN NEW.failure_reason := NULL; END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER refund_status BEFORE UPDATE ON refund_request
  FOR EACH ROW EXECUTE FUNCTION trg_refund_status();

-- BR-29: run daily (Vercel Cron -> /api route). Unanswered choices default to Keep after 7 days.
CREATE OR REPLACE FUNCTION apply_postponement_defaults() RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE user_event_choice c
     SET choice = 'Keep', chosen_at = now()
   WHERE c.choice IS NULL
     AND (SELECT max(l.changed_at) FROM event_status_log l
           WHERE l.event_id = c.event_id AND l.new_status = 'Postponed')
         < now() - interval '7 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

-- ============================================================
-- Settlement
-- ============================================================

-- BR-39 / BR-40. ASSUMPTION: commission is 10% of ticket sales (booking fees excluded).
CREATE OR REPLACE FUNCTION calculate_payout(p_event_id INT, p_commission_rate NUMERIC DEFAULT 0.10)
RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  v_event  event%ROWTYPE;
  v_gross  NUMERIC(12,2);
  v_refund NUMERIC(12,2);
  v_open   BOOLEAN;
  v_id     INT;
BEGIN
  SELECT * INTO v_event FROM event WHERE event_id = p_event_id;
  IF v_event.status <> 'Completed' THEN
    RAISE EXCEPTION 'Payouts are calculated after an event is Completed';
  END IF;

  SELECT coalesce(sum(subtotal - discount_amount), 0) INTO v_gross
    FROM orders WHERE event_id = p_event_id AND order_status IN ('Confirmed', 'Refunded');
  SELECT coalesce(sum(r.refund_amount), 0),
         bool_or(r.status IN ('Pending', 'Processing', 'Failed'))
    INTO v_refund, v_open
    FROM refund_request r JOIN orders o ON o.order_id = r.order_id
   WHERE o.event_id = p_event_id;

  INSERT INTO organizer_payout (organizer_id, event_id, gross_amount, commission_amount,
                                refunds_deducted, net_amount, payout_status)
  VALUES (v_event.organizer_id, p_event_id, v_gross, round(v_gross * p_commission_rate, 2), v_refund,
          v_gross - round(v_gross * p_commission_rate, 2) - v_refund,
          CASE WHEN coalesce(v_open, false) THEN 'Held' ELSE 'Ready' END)
  ON CONFLICT (event_id) DO UPDATE
    SET gross_amount = EXCLUDED.gross_amount, commission_amount = EXCLUDED.commission_amount,
        refunds_deducted = EXCLUDED.refunds_deducted, net_amount = EXCLUDED.net_amount,
        payout_status = EXCLUDED.payout_status
    WHERE organizer_payout.payout_status <> 'Paid'
  RETURNING payout_id INTO v_id;
  RETURN v_id;
END $$;

-- BR-40 / BR-41: pay only verified organizers with no open refunds.
CREATE OR REPLACE FUNCTION trg_payout_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.payout_status = 'Paid' AND (TG_OP = 'INSERT' OR OLD.payout_status <> 'Paid') THEN
    IF NOT (SELECT verified_status FROM organizer WHERE organizer_id = NEW.organizer_id) THEN
      RAISE EXCEPTION 'Organizer % is not verified', NEW.organizer_id;
    END IF;
    IF EXISTS (SELECT 1 FROM refund_request r JOIN orders o ON o.order_id = r.order_id
               WHERE o.event_id = NEW.event_id AND r.status <> 'Completed') THEN
      RAISE EXCEPTION 'Payout is held while refunds for event % are open', NEW.event_id;
    END IF;
    NEW.paid_at := coalesce(NEW.paid_at, now());
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER payout_guard BEFORE INSERT OR UPDATE ON organizer_payout
  FOR EACH ROW EXECUTE FUNCTION trg_payout_guard();

-- ============================================================
-- Support
-- ============================================================

CREATE OR REPLACE FUNCTION trg_support_case_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- BR-42: a linked order must belong to the user opening the case.
  IF NEW.order_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM orders WHERE order_id = NEW.order_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'Order % does not belong to user %', NEW.order_id, NEW.user_id;
  END IF;
  PERFORM assert_staff_role(NEW.assigned_staff_id, ARRAY['Support']);   -- BR-43
  IF NEW.status = 'Resolved' THEN
    NEW.resolved_at := coalesce(NEW.resolved_at, now());
  ELSE
    NEW.resolved_at := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER support_case_guard BEFORE INSERT OR UPDATE ON support_case
  FOR EACH ROW EXECUTE FUNCTION trg_support_case_guard();

-- ============================================================
-- Views for the app
-- ============================================================

-- Public listing: approved events that are not cancelled or finished.
CREATE OR REPLACE VIEW v_public_events AS
SELECT e.event_id, e.title, e.description, e.event_type, e.status,
       coalesce(e.new_date, e.event_date) AS show_date,
       v.venue_name, v.city,
       min(c.price) AS price_from,
       sum(c.quantity_total - c.quantity_sold) AS tickets_left
  FROM event e
  JOIN venue v ON v.venue_id = e.venue_id
  JOIN ticket_category c ON c.event_id = e.event_id
 WHERE e.approved_by IS NOT NULL AND e.status IN ('Scheduled', 'Postponed')
 GROUP BY e.event_id, v.venue_id;

-- BR-34: the manual-intervention queue for operations staff.
CREATE OR REPLACE VIEW v_failed_refund_queue AS
SELECT r.refund_id, r.order_id, o.user_id, u.full_name, u.email, e.title AS event_title,
       r.refund_amount, r.failure_reason, r.initiated_at,
       p.payment_method AS refund_via                          -- BR-33
  FROM refund_request r
  JOIN orders o  ON o.order_id = r.order_id
  JOIN users u   ON u.user_id = o.user_id
  JOIN event e   ON e.event_id = o.event_id
  LEFT JOIN payment p ON p.order_id = o.order_id AND p.payment_status = 'Successful'
 WHERE r.status = 'Failed'
 ORDER BY r.initiated_at;

-- Organizer view: sales and refunds per category.
CREATE OR REPLACE VIEW v_event_sales AS
SELECT e.event_id, e.title, e.organizer_id, c.category_id, c.category_name, c.price,
       c.quantity_total, c.quantity_sold,
       c.quantity_total - c.quantity_sold AS quantity_left
  FROM event e JOIN ticket_category c ON c.event_id = e.event_id;

COMMIT;
