import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EventCard from "@/components/EventCard";
import Poster from "@/components/Poster";
import TicketSelector from "@/components/TicketSelector";
import { Notice, Panel, PanelHeading, Pill, StatusBadge } from "@/components/ui";
import { formatDate, formatTime } from "@/lib/format";
import { getEvent, listSimilarEvents, showDate } from "@/lib/queries/events";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

async function load(id: string) {
  const eventId = Number(id);
  if (!Number.isInteger(eventId) || eventId <= 0) return null;
  return getEvent(eventId);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const data = await load((await params).id);
  return { title: data?.event.title ?? "Event not found" };
}

export default async function EventPage({ params }: { params: Params }) {
  const data = await load((await params).id);
  if (!data) notFound();
  const { event, categories } = data;
  const similar = await listSimilarEvents(event.event_id);
  const when = showDate(event);
  const upcoming = new Date(when) > new Date();
  const onSale = event.status === "Scheduled" && upcoming;
  const closedReason =
    event.status === "Postponed"
      ? "Sales are paused while this event is postponed."
      : event.status === "Cancelled"
        ? "This event was cancelled. Ticket holders are refunded automatically."
        : "Ticket sales for this event have closed.";
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${event.venue_name}, ${event.address ?? ""}, ${event.city}`,
  )}`;

  return (
    <>
      <Panel>
        <div className="relative">
          <Poster title={event.title} type={event.event_type} size="hero" subtitle={`${event.venue_name} · ${event.city}`} />
          <div className="absolute left-4 top-4">
            <StatusBadge status={event.status} />
          </div>
        </div>
      </Panel>

      <Panel className="space-y-2">
        <PanelHeading as="h1">{event.title}</PanelHeading>
        <div className="grid gap-2 sm:grid-cols-2">
          <Pill>{formatDate(when)}</Pill>
          <Pill>{formatTime(when)}</Pill>
        </div>
        <Pill>
          {event.venue_name}
          {event.address ? `, ${event.address}` : ""}, {event.city}
        </Pill>
      </Panel>

      {event.status === "Postponed" && event.new_date && (
        <Notice tone="warn">
          This event was postponed from {formatDate(event.event_date)} to {formatDate(event.new_date)}. Ticket holders can
          keep their tickets or take a full refund from My Tickets.
        </Notice>
      )}
      {event.status === "Cancelled" && (
        <Notice tone="error">This event was cancelled. Every ticket holder gets a full refund with no fee.</Notice>
      )}

      <Panel>
        <nav className="grid grid-cols-3 gap-2 text-sm sm:text-base" aria-label="Event sections">
          <a href="#tickets" className="rounded-full border border-tw-green bg-black py-2 text-center text-tw-green">Tickets</a>
          <a href="#details" className="rounded-full bg-white py-2 text-center text-tw-green-dark hover:bg-neutral-200">Event Details</a>
          <a href="#location" className="rounded-full bg-white py-2 text-center text-tw-green-dark hover:bg-neutral-200">Location</a>
        </nav>
      </Panel>

      <Panel id="tickets" className="scroll-mt-4 space-y-1">
        <PanelHeading>Tickets</PanelHeading>
        <TicketSelector
          eventId={event.event_id}
          categories={categories.map((c) => ({ ...c, quantity_left: Number(c.quantity_left) }))}
          onSale={onSale}
          closedReason={closedReason}
        />
      </Panel>

      <Panel id="details" className="scroll-mt-4 space-y-3">
        <PanelHeading>Event Details</PanelHeading>
        <div className="space-y-2 px-3 pb-3 sm:px-4">
          <p className="leading-relaxed text-neutral-200">{event.description ?? "Details coming soon."}</p>
          <p className="text-sm text-tw-muted">
            {event.event_type} · Organised by {event.organizer_name}
          </p>
        </div>
      </Panel>

      <Panel id="location" className="scroll-mt-4 space-y-3">
        <PanelHeading>Location</PanelHeading>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-3 sm:px-4">
          <p>
            {event.venue_name}
            <br />
            <span className="text-tw-muted">
              {event.address ? `${event.address}, ` : ""}
              {event.city}
            </span>
          </p>
          <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-tw-green px-5 py-2 text-tw-green hover:bg-tw-green hover:text-black">
            Open in Google Maps
          </a>
        </div>
      </Panel>

      {similar.length > 0 && (
        <Panel className="space-y-3">
          <PanelHeading>More Events like this</PanelHeading>
          <div className="grid gap-3 sm:grid-cols-2">
            {similar.map((e) => (
              <EventCard key={e.event_id} event={e} />
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
