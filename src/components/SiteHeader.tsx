import Link from "next/link";
import { getStaff, getUser } from "@/lib/auth";
import { logout } from "@/app/login/actions";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3" aria-label="Ticket Wala home">
      <span className="flex flex-col font-bold uppercase leading-[0.85] tracking-tight">
        <span className="text-[22px]">Ticket</span>
        <span className="text-[22px] text-tw-green">Wala+</span>
      </span>
      <span className="hidden h-10 w-px bg-white sm:block" />
      <span className="hidden text-xs font-semibold uppercase leading-tight sm:block">
        Tickets
        <br />
        anytime
        <br />
        anywhere!
      </span>
    </Link>
  );
}

export default async function SiteHeader() {
  const [user, staff] = await Promise.all([getUser(), getStaff()]);
  return (
    <header className="bg-black">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-4 sm:px-6">
        <Logo />
        <nav className="ml-auto flex items-center gap-4 text-[15px] sm:gap-8" aria-label="Main">
          <Link href="/#events" className="hidden hover:text-tw-green sm:inline">
            Explore
          </Link>
          {staff && (
            <Link href="/admin" className="text-tw-amber hover:text-tw-green">
              Admin
            </Link>
          )}
          <Link href="/my-tickets" className="hover:text-tw-green">
            My Tickets
          </Link>
          {user ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-sm text-tw-muted md:inline">Hi, {user.full_name.split(" ")[0]}</span>
              <form action={logout}>
                <button className="rounded-full border border-tw-green px-4 py-1.5 text-sm text-tw-green hover:bg-tw-green hover:text-black">
                  Sign out
                </button>
              </form>
            </div>
          ) : (
            <Link
              href="/login"
              className="rounded-full bg-tw-green px-4 py-1.5 text-sm font-medium text-black hover:bg-tw-green-dark"
            >
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
