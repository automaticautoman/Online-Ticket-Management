// All dates are shown in Pakistan time, whatever the server's time zone.
const TZ = "Asia/Karachi";

export const formatPKR = (value: number | string) =>
  "Rs " + new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(Number(value));

export const formatDate = (d: string | Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(d));

export const formatShortDate = (d: string | Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(d));

export const formatTime = (d: string | Date) =>
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(d));

export const formatDateTime = (d: string | Date) => `${formatDate(d)}, ${formatTime(d)}`;
