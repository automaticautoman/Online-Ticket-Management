import { listPublicEvents, type PublicEvent } from "@/lib/queries/events";

export const dynamic = "force-dynamic";

const pkr = new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 });

export default async function Home() {
  let events: PublicEvent[] = [];
  let dbError = false;
  try {
    events = await listPublicEvents();
  } catch {
    dbError = true;
  }

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-bold">Upcoming events</h1>
      {dbError && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          Can&apos;t reach the database. Set DATABASE_URL and run <code>npm run db:setup</code>.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((e) => (
          <article key={e.event_id} className="rounded-lg border border-black/10 p-4">
            <p className="text-xs uppercase tracking-wide text-neutral-500">
              {e.event_type} · {e.city}
              {e.status === "Postponed" && <span className="ml-2 text-amber-600">Postponed</span>}
            </p>
            <h2 className="mt-1 text-lg font-semibold">{e.title}</h2>
            <p className="text-sm text-neutral-600">
              {new Date(e.show_date).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })} · {e.venue_name}
            </p>
            <p className="mt-2 text-sm font-medium">From {pkr.format(Number(e.price_from))}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
