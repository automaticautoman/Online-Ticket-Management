import { query } from "@/lib/db";

// The console only acts on events from the test organizer created by db/migrations/001,
// so a slip here can never cancel the demo events the rest of the site shows.
export const TEST_ORGANIZER_EMAIL = "events@testpromotions.test";

export type AdminEvent = {
  event_id: number;
  title: string;
  status: "Scheduled" | "Postponed" | "Cancelled" | "Completed";
  event_date: string;
  new_date: string | null;
  venue_name: string;
  city: string;
  confirmed_orders: number;
  buyers: number;
  tickets_valid: number;
  refunds_open: number;
  refunds_done: number;
  refunded_amount: string;
  choices_open: number;
  choices_keep: number;
  choices_refund: number;
  notifications: number;
};

export async function getTestEvents() {
  return query<AdminEvent>(
    `select e.event_id, e.title, e.status, e.event_date, e.new_date, v.venue_name, v.city,
            (select count(*) from orders o where o.event_id = e.event_id and o.order_status = 'Confirmed')::int as confirmed_orders,
            (select count(distinct o.user_id) from orders o where o.event_id = e.event_id
               and o.order_status in ('Confirmed', 'Refunded'))::int as buyers,
            (select count(*) from ticket t join order_item oi on oi.order_item_id = t.order_item_id
               join orders o on o.order_id = oi.order_id where o.event_id = e.event_id and t.is_valid)::int as tickets_valid,
            (select count(*) from refund_request r join orders o on o.order_id = r.order_id
               where o.event_id = e.event_id and r.status <> 'Completed')::int as refunds_open,
            (select count(*) from refund_request r join orders o on o.order_id = r.order_id
               where o.event_id = e.event_id and r.status = 'Completed')::int as refunds_done,
            coalesce((select sum(r.refund_amount) from refund_request r join orders o on o.order_id = r.order_id
               where o.event_id = e.event_id), 0) as refunded_amount,
            (select count(*) from user_event_choice c where c.event_id = e.event_id and c.choice is null)::int as choices_open,
            (select count(*) from user_event_choice c where c.event_id = e.event_id and c.choice = 'Keep')::int as choices_keep,
            (select count(*) from user_event_choice c where c.event_id = e.event_id and c.choice = 'Refund')::int as choices_refund,
            (select count(*) from notification n where n.event_id = e.event_id)::int as notifications
       from event e
       join organizer g on g.organizer_id = e.organizer_id
       join venue v on v.venue_id = e.venue_id
      where g.contact_email = $1
      order by (e.status in ('Scheduled', 'Postponed')) desc, e.event_id desc`,
    [TEST_ORGANIZER_EMAIL],
  );
}

export type StatusLogRow = {
  log_id: number;
  title: string;
  old_status: string;
  new_status: string;
  reason: string | null;
  changed_at: string;
  changed_by: string | null;
};

export async function getTestStatusLog(limit = 15) {
  return query<StatusLogRow>(
    `select l.log_id, e.title, l.old_status, l.new_status, l.reason, l.changed_at,
            coalesce(s.full_name, g2.organizer_name) as changed_by
       from event_status_log l
       join event e on e.event_id = l.event_id
       join organizer g on g.organizer_id = e.organizer_id
       left join staff s on s.staff_id = l.staff_id
       left join organizer g2 on g2.organizer_id = l.organizer_id
      where g.contact_email = $1
      order by l.changed_at desc, l.log_id desc
      limit $2`,
    [TEST_ORGANIZER_EMAIL, limit],
  );
}
