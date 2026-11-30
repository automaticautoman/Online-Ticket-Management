-- ============================================================
-- Ticketwala Extended: tables, keys and constraints
-- Database Systems (101953), Group 27, Milestone 1 relational schema
-- ============================================================
-- 19 tables. Business rule numbers (BR-xx) refer to the Milestone 1 report.
-- Notes on PostgreSQL naming:
--   * USER is reserved in PostgreSQL, so the table is named users.
--   * ORDER is reserved, so the table is named orders (as in the report).
--   * DATETIME becomes TIMESTAMPTZ; INT ids use GENERATED ALWAYS AS IDENTITY.
-- Integrity triggers and the automated refund engine live in db/engine.sql.
-- WARNING: this file drops and recreates every table. Do not run it on a
-- database whose data you want to keep; add a file in db/migrations instead.
-- ============================================================

BEGIN;

DROP TABLE IF EXISTS
  support_case, organizer_payout, recommendation, notification,
  user_event_choice, refund_request, event_status_log, ticket_scan,
  payment, ticket, order_item, orders, discount_code, ticket_category,
  event, venue, staff, organizer, users
CASCADE;

-- ---------- Accounts ----------

CREATE TABLE users (
  user_id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name      VARCHAR(100) NOT NULL,
  email          VARCHAR(150) NOT NULL UNIQUE,                 -- BR-01
  phone          VARCHAR(20)  NOT NULL,                        -- BR-02
  password_hash  VARCHAR(255) NOT NULL,
  city           VARCHAR(50),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE organizer (
  organizer_id     INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organizer_name   VARCHAR(100) NOT NULL,
  contact_email    VARCHAR(150) NOT NULL UNIQUE,
  contact_phone    VARCHAR(20),
  verified_status  BOOLEAN NOT NULL DEFAULT FALSE                -- BR-03
);

CREATE TABLE staff (
  staff_id       INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name      VARCHAR(100) NOT NULL,
  email          VARCHAR(150) NOT NULL UNIQUE,
  password_hash  VARCHAR(255) NOT NULL,
  role           VARCHAR(20)  NOT NULL
                 CHECK (role IN ('Admin', 'Operations', 'Support', 'Gate')),  -- BR-04
  is_active      BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- Events and inventory ----------

CREATE TABLE venue (
  venue_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  venue_name  VARCHAR(150) NOT NULL,
  city        VARCHAR(50)  NOT NULL,
  address     VARCHAR(255),
  capacity    INT NOT NULL CHECK (capacity > 0)
);

CREATE TABLE event (
  event_id      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organizer_id  INT NOT NULL REFERENCES organizer (organizer_id),   -- BR-05
  venue_id      INT NOT NULL REFERENCES venue (venue_id),           -- BR-05
  approved_by   INT REFERENCES staff (staff_id),                    -- BR-06, NULL until approved
  title         VARCHAR(200) NOT NULL,
  description   TEXT,
  event_type    VARCHAR(50) NOT NULL
                CHECK (event_type IN ('Concert', 'Comedy', 'Festival', 'Workshop', 'Theatre')),
  event_date    TIMESTAMPTZ NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'Scheduled'
                CHECK (status IN ('Scheduled', 'Postponed', 'Cancelled', 'Completed')),  -- BR-10
  new_date      TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT postponed_needs_new_date                                -- BR-10
    CHECK (status <> 'Postponed' OR new_date IS NOT NULL)
);

CREATE TABLE ticket_category (
  category_id     INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id        INT NOT NULL REFERENCES event (event_id) ON DELETE CASCADE,
  category_name   VARCHAR(50) NOT NULL,
  price           DECIMAL(10,2) NOT NULL CHECK (price >= 0),          -- BR-07
  quantity_total  INT NOT NULL CHECK (quantity_total > 0),
  quantity_sold   INT NOT NULL DEFAULT 0 CHECK (quantity_sold >= 0),
  CONSTRAINT no_overselling CHECK (quantity_sold <= quantity_total),  -- BR-08
  UNIQUE (event_id, category_name)
);

CREATE TABLE discount_code (
  code_id           INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code              VARCHAR(30) NOT NULL UNIQUE,
  discount_percent  DECIMAL(5,2) NOT NULL
                    CHECK (discount_percent BETWEEN 0 AND 100),       -- BR-23
  valid_until       TIMESTAMPTZ NOT NULL,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- Orders, tickets, payments ----------

CREATE TABLE orders (
  order_id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           INT NOT NULL REFERENCES users (user_id),           -- BR-13
  event_id          INT NOT NULL REFERENCES event (event_id),          -- BR-13
  discount_code_id  INT REFERENCES discount_code (code_id),
  order_date        TIMESTAMPTZ NOT NULL DEFAULT now(),
  subtotal          DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount   DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  booking_fee       DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (booking_fee >= 0),
  total_amount      DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  order_status      VARCHAR(20) NOT NULL DEFAULT 'Pending'
                    CHECK (order_status IN ('Pending', 'Confirmed', 'Failed', 'Refunded')),
  CONSTRAINT order_total_formula                                       -- BR-16
    CHECK (total_amount = subtotal - discount_amount + booking_fee),
  CONSTRAINT discount_not_above_subtotal CHECK (discount_amount <= subtotal)
);

CREATE TABLE order_item (
  order_item_id  INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id       INT NOT NULL REFERENCES orders (order_id) ON DELETE CASCADE,
  category_id    INT NOT NULL REFERENCES ticket_category (category_id),
  quantity       INT NOT NULL CHECK (quantity > 0),
  unit_price     DECIMAL(10,2) NOT NULL CHECK (unit_price >= 0)        -- BR-15
);

CREATE TABLE ticket (
  ticket_id      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_item_id  INT NOT NULL REFERENCES order_item (order_item_id),
  qr_code        VARCHAR(255) NOT NULL UNIQUE,                         -- BR-18
  is_valid       BOOLEAN NOT NULL DEFAULT TRUE,
  issued_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payment (
  payment_id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id           INT NOT NULL REFERENCES orders (order_id),
  payment_method     VARCHAR(30) NOT NULL
                     CHECK (payment_method IN ('JazzCash', 'Easypaisa', 'Bank Transfer', 'Card', 'Google Pay')),  -- BR-19
  amount             DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
  gateway_reference  VARCHAR(100) UNIQUE,
  payment_status     VARCHAR(20) NOT NULL DEFAULT 'Pending'
                     CHECK (payment_status IN ('Pending', 'Successful', 'Failed')),  -- BR-20
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at            TIMESTAMPTZ,
  CONSTRAINT paid_at_only_when_successful
    CHECK ((payment_status = 'Successful') = (paid_at IS NOT NULL))
);

-- BR-21: at most one successful payment per order.
CREATE UNIQUE INDEX one_successful_payment_per_order
  ON payment (order_id) WHERE payment_status = 'Successful';

CREATE TABLE ticket_scan (
  scan_id      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id    INT NOT NULL REFERENCES ticket (ticket_id),
  staff_id     INT NOT NULL REFERENCES staff (staff_id),
  gate         VARCHAR(30),
  scanned_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  scan_result  VARCHAR(20) NOT NULL
               CHECK (scan_result IN ('Accepted', 'Duplicate', 'Invalid')),  -- BR-25
  synced_at    TIMESTAMPTZ                                                   -- BR-27
);

-- BR-26: a ticket can be Accepted at most once.
CREATE UNIQUE INDEX one_accepted_scan_per_ticket
  ON ticket_scan (ticket_id) WHERE scan_result = 'Accepted';

-- ---------- Event changes and the refund engine ----------

CREATE TABLE event_status_log (
  log_id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id      INT NOT NULL REFERENCES event (event_id),
  old_status    VARCHAR(20) NOT NULL,
  new_status    VARCHAR(20) NOT NULL
                CHECK (new_status IN ('Scheduled', 'Postponed', 'Cancelled', 'Completed')),
  organizer_id  INT REFERENCES organizer (organizer_id),
  staff_id      INT REFERENCES staff (staff_id),
  changed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  reason        TEXT,
  CONSTRAINT exactly_one_actor                                          -- BR-09, BR-11
    CHECK (num_nonnulls(organizer_id, staff_id) = 1)
);

CREATE TABLE refund_request (
  refund_id       INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id        INT NOT NULL UNIQUE REFERENCES orders (order_id),    -- BR-31
  handled_by      INT REFERENCES staff (staff_id),
  trigger_type    VARCHAR(20) NOT NULL
                  CHECK (trigger_type IN ('Auto-Cancel', 'User-Choice')),
  refund_amount   DECIMAL(10,2) NOT NULL CHECK (refund_amount >= 0),
  fee_deducted    DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (fee_deducted >= 0),
  status          VARCHAR(20) NOT NULL DEFAULT 'Pending'
                  CHECK (status IN ('Pending', 'Processing', 'Completed', 'Failed')),  -- BR-34
  initiated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ,
  failure_reason  TEXT,
  CONSTRAINT completed_at_only_when_completed
    CHECK ((status = 'Completed') = (completed_at IS NOT NULL)),
  CONSTRAINT failure_reason_only_when_failed
    CHECK (status = 'Failed' OR failure_reason IS NULL)
);

CREATE TABLE user_event_choice (
  choice_id  INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users (user_id),
  event_id   INT NOT NULL REFERENCES event (event_id),
  choice     VARCHAR(20) CHECK (choice IN ('Keep', 'Refund')),         -- NULL until chosen
  chosen_at  TIMESTAMPTZ,
  UNIQUE (user_id, event_id),
  CONSTRAINT chosen_at_matches_choice CHECK ((choice IS NULL) = (chosen_at IS NULL))
);

CREATE TABLE notification (
  notification_id  INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          INT NOT NULL REFERENCES users (user_id),
  event_id         INT NOT NULL REFERENCES event (event_id),
  channel          VARCHAR(20) NOT NULL CHECK (channel IN ('App', 'SMS', 'Email')),  -- BR-30
  message_body     TEXT NOT NULL,
  sent_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivery_status  VARCHAR(20) NOT NULL DEFAULT 'Sent'
                   CHECK (delivery_status IN ('Sent', 'Delivered', 'Failed'))
);

CREATE TABLE recommendation (
  recommendation_id     INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id               INT NOT NULL REFERENCES users (user_id),
  source_event_id       INT NOT NULL REFERENCES event (event_id),
  recommended_event_id  INT NOT NULL REFERENCES event (event_id),
  discount_code_id      INT REFERENCES discount_code (code_id),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (source_event_id <> recommended_event_id),
  UNIQUE (user_id, source_event_id, recommended_event_id)
);

-- ---------- Settlement and support ----------

CREATE TABLE organizer_payout (
  payout_id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organizer_id       INT NOT NULL REFERENCES organizer (organizer_id),
  event_id           INT NOT NULL UNIQUE REFERENCES event (event_id),  -- BR-41
  gross_amount       DECIMAL(12,2) NOT NULL CHECK (gross_amount >= 0),
  commission_amount  DECIMAL(12,2) NOT NULL CHECK (commission_amount >= 0),
  refunds_deducted   DECIMAL(12,2) NOT NULL CHECK (refunds_deducted >= 0),
  net_amount         DECIMAL(12,2) NOT NULL,
  payout_status      VARCHAR(20) NOT NULL DEFAULT 'Held'
                     CHECK (payout_status IN ('Held', 'Ready', 'Paid')),
  paid_at            TIMESTAMPTZ,
  CONSTRAINT payout_net_formula                                         -- BR-39
    CHECK (net_amount = gross_amount - commission_amount - refunds_deducted),
  CONSTRAINT paid_at_only_when_paid CHECK ((payout_status = 'Paid') = (paid_at IS NOT NULL))
);

CREATE TABLE support_case (
  case_id            INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id            INT NOT NULL REFERENCES users (user_id),
  order_id           INT REFERENCES orders (order_id),                  -- BR-42
  assigned_staff_id  INT REFERENCES staff (staff_id),                   -- BR-43
  subject            VARCHAR(200) NOT NULL,
  description        TEXT,
  status             VARCHAR(20) NOT NULL DEFAULT 'Open'
                     CHECK (status IN ('Open', 'In Progress', 'Resolved')),
  opened_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at        TIMESTAMPTZ,
  CONSTRAINT resolved_at_only_when_resolved
    CHECK ((status = 'Resolved') = (resolved_at IS NOT NULL))
);

-- ---------- Indexes for common lookups ----------

CREATE INDEX idx_event_listing        ON event (status, event_date);
CREATE INDEX idx_event_organizer      ON event (organizer_id);
CREATE INDEX idx_event_venue          ON event (venue_id);
CREATE INDEX idx_venue_city           ON venue (city);
CREATE INDEX idx_category_event       ON ticket_category (event_id);
CREATE INDEX idx_orders_user          ON orders (user_id);
CREATE INDEX idx_orders_event_status  ON orders (event_id, order_status);
CREATE INDEX idx_order_item_order     ON order_item (order_id);
CREATE INDEX idx_ticket_order_item    ON ticket (order_item_id);
CREATE INDEX idx_payment_order        ON payment (order_id);
CREATE INDEX idx_scan_ticket          ON ticket_scan (ticket_id);
CREATE INDEX idx_status_log_event     ON event_status_log (event_id, changed_at);
CREATE INDEX idx_refund_status        ON refund_request (status);   -- failed-refund queue
CREATE INDEX idx_notification_user    ON notification (user_id, sent_at);
CREATE INDEX idx_choice_pending       ON user_event_choice (event_id) WHERE choice IS NULL;
CREATE INDEX idx_recommendation_user  ON recommendation (user_id);
CREATE INDEX idx_support_status       ON support_case (status);

COMMIT;
