import type { ReactNode } from "react";

// Rounded dark panel used for every section, as on ticketwala.pk.
export function Panel({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-[30px] bg-tw-panel p-2 sm:p-3 ${className}`}>
      {children}
    </section>
  );
}

// Black pill with green text that heads a panel.
export function PanelHeading({ children, as: Tag = "h2" }: { children: ReactNode; as?: "h1" | "h2" }) {
  return (
    <Tag className="rounded-full bg-black px-6 py-3 text-center text-2xl font-medium text-tw-green sm:text-[26px]">
      {children}
    </Tag>
  );
}

export function Pill({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-full bg-black px-5 py-2.5 text-center text-tw-green ${className}`}>{children}</div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Scheduled: "bg-tw-green text-black",
    Postponed: "bg-tw-amber text-black",
    Cancelled: "bg-tw-red text-white",
    Completed: "bg-neutral-600 text-white",
  };
  const label = status === "Scheduled" ? "LIVE" : status.toUpperCase();
  return (
    <span className={`rounded-md px-2.5 py-0.5 text-xs font-semibold tracking-wide ${styles[status] ?? styles.Completed}`}>
      {label}
    </span>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warn"; children: ReactNode }) {
  const styles = {
    info: "border-tw-line bg-black text-neutral-200",
    error: "border-tw-red/60 bg-tw-red/10 text-red-200",
    success: "border-tw-green/60 bg-tw-green/10 text-green-200",
    warn: "border-tw-amber/60 bg-tw-amber/10 text-amber-100",
  };
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-sm ${styles[tone]}`}>{children}</div>;
}

export const greenButton =
  "inline-flex items-center justify-center rounded-full bg-tw-green px-6 py-2.5 font-medium text-black transition hover:bg-tw-green-dark disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400";

export const outlineButton =
  "inline-flex items-center justify-center rounded-full border border-tw-green px-5 py-2 font-medium text-tw-green transition hover:bg-tw-green hover:text-black";

export const pillInput =
  "w-full rounded-full border-[3px] border-black bg-white px-4 py-2 text-sm text-black outline-none placeholder:text-neutral-500 focus:border-tw-green";
