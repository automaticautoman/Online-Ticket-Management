-- ============================================================
-- 002: ready-made postponed and cancelled examples for tester@example.test
--
-- Migration 001 left all three Test events Scheduled, for trying the Admin console.
-- This adds a second batch and changes two of them right away through
-- change_event_status(), so My Tickets shows a postponement (keep/refund choice)
-- and a cancellation (automatic refund, void QR codes) without any setup.
-- ============================================================

DO $$
DECLARE
  v_admin INT;
  v_first INT;
BEGIN
  SELECT staff_id INTO v_admin FROM staff WHERE email = 'testadmin@ticketwala.test';
  SELECT coalesce(max(event_id), 0) INTO v_first FROM event;
  PERFORM create_status_test_events();

  PERFORM change_event_status(e.event_id, 'Postponed',
                              e.event_date + interval '14 days', NULL, v_admin, 'Headline artist''s flight was cancelled')
     FROM event e WHERE e.event_id > v_first AND e.title = 'Test: Rooftop Jazz Night';

  PERFORM change_event_status(e.event_id, 'Cancelled', NULL, NULL, v_admin, 'Venue closed for repairs')
     FROM event e WHERE e.event_id > v_first AND e.title = 'Test: Comedy Open Mic';
END $$;
