import { query } from "@/lib/db";

export const EVENT_TYPES = ["Concert", "Comedy", "Festival", "Workshop", "Theatre"] as const;

export type PublicEvent = {
  event_id: number;
  title: string;
  event_type: string;
  status: "Scheduled" | "Postponed";
  show_date: string;
  venue_name: string;
  city: string;
  price_from: string;
  tickets_left: string;
};

export type EventFilters = { city?: string; type?: string; q?: string };

export async function listPublicEvents(filters: EventFilters = {}) {
  return query<PublicEvent>(
    `select event_id, title, event_type, status, show_date, venue_name, city, price_from, tickets_left
       from v_public_events
      where ($1::text is null or city = $1)
        and ($2::text is null or event_type = $2)
        and ($3::text is null or title ilike '%' || $3 || '%' or venue_name ilike '%' || $3 || '%')
        and show_date > now()
      order by show_date`,
    [filters.city || null, filters.type || null, filters.q?.trim() || null],
  );
}

export async function listCities() {
  const rows = await query<{ city: string }>("select distinct city from v_public_events order by city");
  return rows.map((r) => r.city);
}

export type EventDetail = {
  event_id: number;
  title: string;
  description: string | null;
  event_type: string;
  status: "Scheduled" | "Postponed" | "Cancelled" | "Completed";
  event_date: string;
  new_date: string | null;
  approved: boolean;
  venue_name: string;
  city: string;
  address: string | null;
  organizer_name: string;
};

export type Category = {
  category_id: number;
  category_name: string;
  price: string;
  quantity_left: number;
};

export async function getEvent(eventId: number) {
  const [event] = await query<EventDetail>(
    `select e.event_id, e.title, e.description, e.event_type, e.status, e.event_date, e.new_date,
            e.approved_by is not null as approved,
            v.venue_name, v.city, v.address, o.organizer_name
       from event e
       join venue v on v.venue_id = e.venue_id
       join organizer o on o.organizer_id = e.organizer_id
      where e.event_id = $1`,
    [eventId],
  );
  if (!event || !event.approved) return null;
  const categories = await query<Category>(
    `select category_id, category_name, price, quantity_total - quantity_sold as quantity_left
       from ticket_category where event_id = $1 order by price, category_id`,
    [eventId],
  );
  return { event, categories };
}

// Same city and type first, then anything else upcoming.
export async function listSimilarEvents(eventId: number, limit = 4) {
  return query<PublicEvent>(
    `select p.event_id, p.title, p.event_type, p.status, p.show_date, p.venue_name, p.city, p.price_from, p.tickets_left
       from v_public_events p
       join event src on src.event_id = $1
       join venue sv on sv.venue_id = src.venue_id
      where p.event_id <> $1 and p.show_date > now()
      order by (p.city = sv.city)::int + (p.event_type = src.event_type)::int desc, p.show_date
      limit $2`,
    [eventId, limit],
  );
}

export const showDate = (e: { event_date: string; new_date: string | null; status: string }) =>
  e.status === "Postponed" && e.new_date ? e.new_date : e.event_date;
