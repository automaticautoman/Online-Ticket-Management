// Generated poster art. The schema has no image column, so each event type
// gets its own gradient and the title is set as the artwork.
const art: Record<string, { bg: string; glow: string; label: string }> = {
  Concert: { bg: "from-[#2a0845] via-[#6441a5] to-[#e94057]", glow: "bg-fuchsia-400/40", label: "LIVE IN CONCERT" },
  Comedy: { bg: "from-[#1f1c2c] via-[#b8860b] to-[#f7b733]", glow: "bg-yellow-300/40", label: "STAND-UP COMEDY" },
  Festival: { bg: "from-[#3a1c71] via-[#d76d77] to-[#ffaf7b]", glow: "bg-orange-300/40", label: "FESTIVAL" },
  Workshop: { bg: "from-[#0f2027] via-[#1d6b5f] to-[#56ab2f]", glow: "bg-emerald-300/40", label: "WORKSHOP" },
  Theatre: { bg: "from-[#200122] via-[#6f0000] to-[#c0392b]", glow: "bg-red-400/40", label: "THEATRE" },
};

export default function Poster({
  title,
  type,
  size = "card",
  subtitle,
}: {
  title: string;
  type: string;
  size?: "card" | "hero";
  subtitle?: string;
}) {
  const a = art[type] ?? art.Concert;
  const hero = size === "hero";
  return (
    <div
      className={`relative isolate overflow-hidden rounded-[22px] bg-gradient-to-br ${a.bg} ${
        hero ? "aspect-[16/9] sm:aspect-[21/8]" : "aspect-[16/9]"
      }`}
      aria-hidden="true"
    >
      <div className={`absolute -right-10 -top-10 h-2/3 w-1/2 rounded-full blur-3xl ${a.glow}`} />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_80%,rgba(255,255,255,0.12),transparent_40%)]" />
      <div className={`absolute inset-0 flex flex-col items-center justify-center px-6 text-center ${hero ? "gap-3" : "gap-1"}`}>
        <span className={`font-medium tracking-[0.3em] text-white/70 ${hero ? "text-xs sm:text-sm" : "text-[10px]"}`}>
          {a.label}
        </span>
        <span
          className={`font-bold uppercase leading-none text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)] ${
            hero ? "text-3xl sm:text-6xl" : "text-xl sm:text-2xl"
          }`}
        >
          {title}
        </span>
        {subtitle && <span className={`text-white/80 ${hero ? "text-sm sm:text-lg" : "text-xs"}`}>{subtitle}</span>}
      </div>
    </div>
  );
}
