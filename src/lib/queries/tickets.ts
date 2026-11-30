import { query } from "@/lib/db";

export type MyOrder = {
  order_id: number;
  order_date: string;
  order_status: "Pending" | "Confirmed" | "Failed" | "Refunded";
  subtotal: string;
  discount_amount: string;
  booking_fee: string;
  total_amount: string;
  event_id: number;
  title: string;
  event_type: string;
  event_status: "Scheduled" | "Postponed" | "Cancelled" | "Completed";
  event_date: string;
  new_date: string | null;
  venue_name: string;
  city: string;
  payment_method: string | null;
  payment_status: string | null;
  refund_status: "Pending" | "Processing" | "Completed" | "Failed" | null;
  refund_amount: string | null;
  refund_trigger: string | null;
  refund_initiated_at: string | null;
  refund_completed_at: string | null;
  has_choice: boolean;
  choice: "Keep" | "Refund" | null;
  choice_deadline: string | null;
};

export type MyLine = { order_id: number; category_name: string; quantity: number; unit_price: string };
export type MyTicket = {
  ticket_id: number;
  order_id: number;
  category_name: string;
  qr_code: string;
  is_valid: boolean;
  scanned: boolean;
};

export async function getMyOrders(userId: number) {
  const orders = await query<MyOrder>(
    `select o.order_id, o.order_date, o.order_status, o.subtotal, o.discount_amount, o.booking_fee, o.total_amount,
            e.event_id, e.title, e.event_type, e.status as event_status, e.event_date, e.new_date,
            v.venue_name, v.city,
            p.payment_method, p.payment_status,
            r.status as refund_status, r.refund_amount, r.trigger_type as refund_trigger,
            r.initiated_at as refund_initiated_at, r.completed_at as refund_completed_at,
            c.choice_id is not null as has_choice, c.choice,
            (select max(l.changed_at) from event_status_log l
              where l.event_id = e.event_id and l.new_status = 'Postponed') + interval '7 days' as choice_deadline
       from orders o
       join event e on e.event_id = o.event_id
       join venue v on v.venue_id = e.venue_id
       left join lateral (
         select payment_method, payment_status from payment
          where order_id = o.order_id
          order by (payment_status = 'Successful') desc, created_at desc, payment_id desc
          limit 1) p on true
       left join refund_request r on r.order_id = o.order_id
       left join user_event_choice c on c.user_id = o.user_id and c.event_id = o.event_id
      where o.user_id = $1
      order by o.order_date desc, o.order_id desc`,
    [userId],
  );
  const ids = orders.map((o) => o.order_id);
  const [lines, tickets] = ids.length
    ? await Promise.all([
        query<MyLine>(
          `select oi.order_id, tc.category_name, oi.quantity, oi.unit_price
             from order_item oi join ticket_category tc on tc.category_id = oi.category_id
            where oi.order_id = any($1) order by oi.order_item_id`,
          [ids],
        ),
        query<MyTicket>(
          `select t.ticket_id, oi.order_id, tc.category_name, t.qr_code, t.is_valid,
                  exists (select 1 from ticket_scan s where s.ticket_id = t.ticket_id and s.scan_result = 'Accepted') as scanned
             from ticket t
             join order_item oi on oi.order_item_id = t.order_item_id
             join ticket_category tc on tc.category_id = oi.category_id
            where oi.order_id = any($1) order by t.ticket_id`,
          [ids],
        ),
      ])
    : [[], []];
  return { orders, lines, tickets };
}

export type MyRecommendation = {
  event_id: number;
  title: string;
  event_type: string;
  show_date: string;
  city: string;
  venue_name: string;
  source_title: string;
  code: string | null;
  discount_percent: string | null;
  valid_until: string | null;
};

// BR-37: suggestions for users affected by a change, with the attached discount code.
export async function getMyRecommendations(userId: number) {
  return query<MyRecommendation>(
    `select distinct on (p.event_id)
            p.event_id, p.title, p.event_type, p.show_date, p.city, p.venue_name,
            src.title as source_title,
            case when dc.is_active and dc.valid_until > now() then dc.code end as code,
            case when dc.is_active and dc.valid_until > now() then dc.discount_percent end as discount_percent,
            case when dc.is_active and dc.valid_until > now() then dc.valid_until end as valid_until
       from recommendation r
       join v_public_events p on p.event_id = r.recommended_event_id and p.status = 'Scheduled' and p.show_date > now()
       join event src on src.event_id = r.source_event_id
       left join discount_code dc on dc.code_id = r.discount_code_id
      where r.user_id = $1
      order by p.event_id, r.created_at desc`,
    [userId],
  );
}

export type MyNotification = { notification_id: number; message_body: string; sent_at: string; title: string };

export async function getMyNotifications(userId: number) {
  return query<MyNotification>(
    `select n.notification_id, n.message_body, n.sent_at, e.title
       from notification n join event e on e.event_id = n.event_id
      where n.user_id = $1 and n.channel = 'App'
      order by n.sent_at desc, n.notification_id desc limit 10`,
    [userId],
  );
}
