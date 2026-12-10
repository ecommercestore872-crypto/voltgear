/** Date filter for admin order pages. Day boundaries are Pakistan time (Asia/Karachi, UTC+5, no DST). */
export const ORDER_DATE_OPTIONS = [
  { value: "2", label: "Today + yesterday" },
  { value: "3", label: "Last 3 days" },
  { value: "7", label: "7 days" },
  { value: "14", label: "14 days" },
  { value: "30", label: "30 days" },
  { value: "all", label: "All" },
] as const;

export type OrderDateRange = (typeof ORDER_DATE_OPTIONS)[number]["value"];

const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function parseOrderDateRange(raw: string | null | undefined, fallback: OrderDateRange): OrderDateRange {
  return ORDER_DATE_OPTIONS.find((o) => o.value === raw)?.value ?? fallback;
}

/** Whole days since 1970 in Pakistan time. */
function pktDay(ms: number): number {
  return Math.floor((ms + PKT_OFFSET_MS) / DAY_MS);
}

/** ISO start of the range (midnight Pakistan time), or null for "all". */
export function orderDateRangeStart(range: OrderDateRange, now: Date = new Date()): string | null {
  if (range === "all") return null;
  const firstDay = pktDay(now.getTime()) - (Number(range) - 1);
  return new Date(firstDay * DAY_MS - PKT_OFFSET_MS).toISOString();
}

/** Days between the order date and today in Pakistan time. */
export function orderAgeDays(createdAt: string, now: Date = new Date()): number {
  return Math.max(0, pktDay(now.getTime()) - pktDay(new Date(createdAt).getTime()));
}

export function orderAgeLabel(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days old`;
}

function dayStartMs(date: string | null | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((date ?? "").trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return ms - PKT_OFFSET_MS;
}

/** Custom from/to dates (YYYY-MM-DD, Pakistan days). `until` is exclusive, so the end day is included. */
export function customRangeBounds(
  from: string | null | undefined,
  to: string | null | undefined,
): { since: string | null; until: string | null } {
  let a = dayStartMs(from);
  let b = dayStartMs(to);
  if (a !== null && b !== null && a > b) [a, b] = [b, a];
  return {
    since: a === null ? null : new Date(a).toISOString(),
    until: b === null ? null : new Date(b + DAY_MS).toISOString(),
  };
}
