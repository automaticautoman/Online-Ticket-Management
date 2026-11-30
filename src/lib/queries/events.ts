import { query } from "@/lib/db";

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

export async function listPublicEvents(filters: { city?: string; type?: string } = {}) {
  return query<PublicEvent>(
    `select event_id, title, event_type, status, show_date, venue_name, city, price_from, tickets_left
       from v_public_events
      where ($1::text is null or city = $1)
        and ($2::text is null or event_type = $2)
      order by show_date`,
    [filters.city ?? null, filters.type ?? null],
  );
}
