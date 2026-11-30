import Link from "next/link";
import EventCard from "@/components/EventCard";
import Poster from "@/components/Poster";
import { Notice, Panel, PanelHeading, StatusBadge, pillInput } from "@/components/ui";
import { formatShortDate } from "@/lib/format";
import { EVENT_TYPES, listCities, listPublicEvents, type PublicEvent } from "@/lib/queries/events";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ city?: string; type?: string; q?: string }>;

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const { city = "", type = "", q = "" } = await searchParams;
  let events: PublicEvent[] = [];
  let featured: PublicEvent | undefined;
  let cities: string[] = [];
  let dbError = false;
  try {
    [events, cities] = await Promise.all([listPublicEvents({ city, type, q }), listCities()]);
    featured = (await listPublicEvents()).find((e) => e.status === "Scheduled");
  } catch {
    dbError = true;
  }
  const filtered = Boolean(city || type || q);

  return (
    <>
      {dbError && (
        <Notice tone="error">
          Can&apos;t reach the database. Set DATABASE_URL and run <code>npm run db:setup</code>.
        </Notice>
      )}

      {featured && (
        <Panel>
          <Link href={`/event/${featured.event_id}`} className="relative block rounded-[22px] outline-none ring-tw-green focus-visible:ring-2">
            <Poster title={featured.title} type={featured.event_type} size="hero" subtitle={featured.venue_name} />
            <div className="absolute left-4 top-4">
              <StatusBadge status={featured.status} />
            </div>
            <div className="absolute inset-x-0 bottom-0 rounded-b-[22px] bg-gradient-to-t from-black/90 to-transparent px-4 pb-3 pt-12">
              <p className="text-xl font-medium">{featured.title}</p>
              <div className="flex justify-between text-sm">
                <span>{formatShortDate(featured.show_date)}</span>
                <span>{featured.city}</span>
              </div>
            </div>
          </Link>
        </Panel>
      )}

      <Panel id="events" className="scroll-mt-4 space-y-3">
        <PanelHeading>Events</PanelHeading>

        <form method="get" action="/#events" className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
          <label className="sr-only" htmlFor="city">City</label>
          <select id="city" name="city" defaultValue={city} className={pillInput}>
            <option value="">Select City</option>
            {cities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <label className="sr-only" htmlFor="type">Category</label>
          <select id="type" name="type" defaultValue={type} className={pillInput}>
            <option value="">Select Category</option>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <div className="flex rounded-full border-[3px] border-black bg-white">
            <label className="sr-only" htmlFor="q">Search</label>
            <input
              id="q"
              name="q"
              defaultValue={q}
              placeholder="Search by keyword"
              className="min-w-0 flex-1 rounded-l-full bg-transparent px-4 py-2 text-sm text-black outline-none placeholder:text-neutral-500"
            />
            <button className="rounded-r-full bg-tw-green px-5 text-sm font-medium text-black hover:bg-tw-green-dark">
              Search
            </button>
          </div>
        </form>

        {filtered && (
          <p className="px-2 text-sm text-tw-muted">
            {events.length} event{events.length === 1 ? "" : "s"} found.{" "}
            <Link href="/#events" className="text-tw-green underline">Clear filters</Link>
          </p>
        )}

        {events.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {events.map((e) => (
              <EventCard key={e.event_id} event={e} />
            ))}
          </div>
        ) : (
          !dbError && <p className="py-10 text-center text-tw-muted">No upcoming events match your search.</p>
        )}
      </Panel>
    </>
  );
}
