import Link from "next/link";
import { Logo } from "@/components/SiteHeader";

export default function SiteFooter() {
  return (
    <footer className="mx-auto mt-10 max-w-6xl px-4 pb-8 sm:px-6">
      <div className="grid gap-6 rounded-[30px] bg-tw-panel p-6 sm:grid-cols-[1fr_2fr] sm:p-8">
        <div className="space-y-3">
          <Logo />
          <p className="text-sm text-tw-muted">
            Extended Ticket Wala with automatic refunds when an event is cancelled or postponed.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-6 rounded-[24px] bg-black p-6 sm:grid-cols-3">
          <div>
            <h3 className="mb-2 text-lg text-tw-green">Explore</h3>
            <ul className="space-y-1.5 text-sm">
              <li><Link href="/#events" className="hover:text-tw-green">All events</Link></li>
              <li><Link href="/?type=Concert#events" className="hover:text-tw-green">Concerts</Link></li>
              <li><Link href="/?type=Comedy#events" className="hover:text-tw-green">Comedy</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-lg text-tw-green">Account</h3>
            <ul className="space-y-1.5 text-sm">
              <li><Link href="/my-tickets" className="hover:text-tw-green">My Tickets</Link></li>
              <li><Link href="/login" className="hover:text-tw-green">Sign in</Link></li>
              <li><Link href="/signup" className="hover:text-tw-green">Create account</Link></li>
            </ul>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <h3 className="mb-2 text-lg text-tw-green">Refund policy</h3>
            <p className="text-sm text-tw-muted">
              Cancelled events are refunded in full automatically, with no fee. For postponed events you choose:
              keep your ticket or take a refund.
            </p>
          </div>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-tw-muted">
        Database Systems course project, Group 27. Not affiliated with Ticket Wala.
      </p>
    </footer>
  );
}
