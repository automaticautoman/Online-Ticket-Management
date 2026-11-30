import Link from "next/link";
import Poster from "@/components/Poster";
import { StatusBadge } from "@/components/ui";
import { formatShortDate } from "@/lib/format";
import type { PublicEvent } from "@/lib/queries/events";

export default function EventCard({ event }: { event: PublicEvent }) {
  return (
    <Link
      href={`/event/${event.event_id}`}
      className="group block rounded-[26px] bg-black p-1.5 outline-none ring-tw-green transition hover:ring-2 focus-visible:ring-2"
    >
      <div className="relative">
        <div className="transition group-hover:brightness-110">
          <Poster title={event.title} type={event.event_type} />
        </div>
        <div className="absolute left-3 top-3">
          <StatusBadge status={event.status} />
        </div>
        <div className="absolute inset-x-0 bottom-0 rounded-b-[22px] bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pb-2.5 pt-10">
          <p className="truncate text-lg font-medium text-white">{event.title}</p>
          <div className="flex justify-between text-sm text-white/90">
            <span>{formatShortDate(event.show_date)}</span>
            <span>{event.city}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
