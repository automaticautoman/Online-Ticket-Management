import Link from "next/link";

const nav = [
  { href: "/movies", label: "Movies" },
  { href: "/events", label: "Events" },
  { href: "/sports", label: "Sports" },
  { href: "/theatre", label: "Theatre" },
];

// Layout shell only. Restyle to match the original site once we pull its look.
export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-black/10 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4">
        <Link href="/" className="text-xl font-bold tracking-tight">
          Ticketwala<span className="text-red-600">+</span>
        </Link>
        <nav className="hidden gap-6 text-sm font-medium md:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-red-600">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <Link href="/login" className="hover:text-red-600">Sign in</Link>
        </div>
      </div>
    </header>
  );
}
