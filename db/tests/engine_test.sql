-- ============================================================
-- Smoke test for the business rules and refund engine.
-- Run on a fresh, seeded database: npm run db:test
-- Every check RAISEs on failure; the whole test rolls back at the end.
-- ============================================================

BEGIN;

DO $$
DECLARE
  n INT;
  t INT;
  failed BOOLEAN;
BEGIN
  -- Totals (BR-16): 2x3500 + 9000 = 16000, 10% off = 1600, +720 fee = 15120
  ASSERT (SELECT total_amount FROM orders WHERE order_id = 1) = 15120, 'order 1 total';
  -- Tickets issued per unit (BR-18)
  ASSERT (SELECT count(*) FROM ticket t JOIN order_item oi USING (order_item_id) WHERE oi.order_id = 1) = 3, 'order 1 tickets';
  ASSERT (SELECT quantity_sold FROM ticket_category WHERE category_id = 1) = 3, 'stock reserved';

  -- BR-21: a second successful payment is rejected
  BEGIN
    INSERT INTO payment (order_id, payment_method, amount, payment_status) VALUES (1, 'Card', 15120, 'Successful');
    RAISE EXCEPTION 'BR-21 not enforced';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  -- BR-08: overselling is rejected
  INSERT INTO orders (user_id, event_id) VALUES (3, 1) RETURNING order_id INTO n;
  BEGIN
    INSERT INTO order_item (order_id, category_id, quantity) VALUES (n, 2, 999);
    RAISE EXCEPTION 'BR-08 not enforced';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- BR-09: direct status edits are blocked
  BEGIN
    UPDATE event SET status = 'Cancelled' WHERE event_id = 1;
    RAISE EXCEPTION 'BR-09 not enforced';
  EXCEPTION WHEN raise_exception THEN NULL; END;

  -- BR-09: another organizer cannot change event 1
  BEGIN
    PERFORM change_event_status(1, 'Cancelled', NULL, 2, NULL, 'not mine');
    RAISE EXCEPTION 'BR-09 owner check not enforced';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'BR-09%' THEN RAISE; END IF;
  END;

  -- Gate scan: first Accepted, then Duplicate (BR-26)
  SELECT ticket_id INTO t FROM ticket t JOIN order_item oi USING (order_item_id) WHERE oi.order_id = 3 LIMIT 1;
  INSERT INTO ticket_scan (ticket_id, staff_id, gate, scan_result) VALUES (t, 4, 'A', 'Accepted');
  INSERT INTO ticket_scan (ticket_id, staff_id, gate, scan_result) VALUES (t, 4, 'A', 'Accepted');
  ASSERT (SELECT array_agg(scan_result ORDER BY scan_id) FROM ticket_scan WHERE ticket_id = t)
         = ARRAY['Accepted', 'Duplicate']::varchar[], 'scan results';

  -- ===== Cancel event 1 (BR-28, BR-30, BR-35, BR-37) =====
  PERFORM change_event_status(1, 'Cancelled', NULL, 1, NULL, 'Weather');
  ASSERT (SELECT count(*) FROM refund_request r JOIN orders o USING (order_id) WHERE o.event_id = 1) = 2, 'two auto refunds';
  ASSERT (SELECT refund_amount FROM refund_request WHERE order_id = 1) = 15120, 'full refund incl. fee';
  ASSERT (SELECT bool_and(fee_deducted = 0) FROM refund_request), 'no fee';
  ASSERT (SELECT count(*) FROM notification WHERE event_id = 1) = 6, '2 users x 3 channels';
  ASSERT NOT (SELECT bool_or(is_valid) FROM ticket t JOIN order_item oi USING (order_item_id)
              JOIN orders o USING (order_id) WHERE o.event_id = 1), 'tickets voided';
  ASSERT (SELECT count(*) FROM recommendation WHERE source_event_id = 1) >= 2, 'recommendations made';
  ASSERT (SELECT count(*) FROM event_status_log WHERE event_id = 1) = 1, 'logged';

  -- Re-running the engine never refunds twice (BR-31)
  INSERT INTO refund_request (order_id, trigger_type, refund_amount) VALUES (1, 'Auto-Cancel', 1)
    ON CONFLICT (order_id) DO NOTHING;
  ASSERT (SELECT count(*) FROM refund_request WHERE order_id = 1) = 1, 'idempotent';

  -- Failed refund queue, then staff resolves it
  UPDATE refund_request SET status = 'Failed', failure_reason = 'JazzCash timeout' WHERE order_id = 1;
  ASSERT (SELECT count(*) FROM v_failed_refund_queue) = 1, 'failed queue';
  UPDATE refund_request SET status = 'Completed', handled_by = 2 WHERE order_id = 1;
  ASSERT (SELECT order_status FROM orders WHERE order_id = 1) = 'Refunded', 'order refunded';

  -- Log is append-only (BR-11)
  BEGIN
    DELETE FROM event_status_log;
    RAISE EXCEPTION 'BR-11 not enforced';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'BR-11%' THEN RAISE; END IF;
  END;

  -- ===== Postpone event 3 (BR-29, BR-36) =====
  PERFORM change_event_status(3, 'Postponed', now() + interval '40 days', NULL, 1, 'Venue issue');
  ASSERT (SELECT count(*) FROM user_event_choice WHERE event_id = 3 AND choice IS NULL) = 1, 'pending choice';
  ASSERT (SELECT count(*) FROM refund_request r JOIN orders o USING (order_id) WHERE o.event_id = 3) = 0, 'no auto refund';
  UPDATE user_event_choice SET choice = 'Refund' WHERE event_id = 3 AND user_id = 3;
  ASSERT (SELECT trigger_type FROM refund_request WHERE order_id = 3) = 'User-Choice', 'user-choice refund';
  ASSERT (SELECT quantity_sold FROM ticket_category WHERE category_id = 4) = 0, 'stock returned';

  -- Postponing without a new date is rejected (BR-10)
  BEGIN
    PERFORM change_event_status(2, 'Postponed', NULL, 1, NULL, 'no date');
    RAISE EXCEPTION 'BR-10 not enforced';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- Unverified organizer cannot list (BR-03)
  failed := FALSE;
  BEGIN
    INSERT INTO event (organizer_id, venue_id, title, event_type, event_date) VALUES (3, 1, 'X', 'Concert', now());
  EXCEPTION WHEN raise_exception THEN failed := TRUE; END;
  ASSERT failed, 'BR-03';

  RAISE NOTICE 'All engine checks passed';
END $$;

ROLLBACK;
