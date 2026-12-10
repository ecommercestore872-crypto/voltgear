/** Admin orders list + search helpers (pure, testable). */

import { ORDER_SOURCES, type OrderSource } from "@/lib/admin-order-edit-rules";

export const ADMIN_ORDERS_PAGE_SIZE = 50;
export const ADMIN_ORDER_SEARCH_MAX_LEN = 80;

export type AdminOrderTabCounts = {
  all: number;
  new: number;
  processing: number;
  shipped: number;
  delivered: number;
  cancelled: number;
  archived: number;
};

export function sanitizeAdminOrderSearchTerm(term: string): string {
  return term.trim().replace(/[%]/g, "").slice(0, ADMIN_ORDER_SEARCH_MAX_LEN);
}

export function adminOrderSearchPattern(term: string): string | null {
  const cleaned = sanitizeAdminOrderSearchTerm(term);
  if (cleaned.length < 2) return null;
  return `%${cleaned}%`;
}

export function normalizeAdminOrdersPage(page: unknown): number {
  const n = typeof page === "string" ? parseInt(page, 10) : Number(page);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.floor(n);
}

export function adminOrdersRange(page: number, pageSize = ADMIN_ORDERS_PAGE_SIZE): {
  from: number;
  to: number;
} {
  const safePage = Math.max(1, page);
  const from = (safePage - 1) * pageSize;
  const to = from + pageSize - 1;
  return { from, to };
}

/** Maps orders UI tab to DB `status` filter (null = all). */
export function adminOrdersStatusForTab(
  tab: string | null | undefined,
): string | null {
  if (!tab || tab === "all") return null;
  if (
    tab === "new" ||
    tab === "processing" ||
    tab === "shipped" ||
    tab === "delivered" ||
    tab === "cancelled"
  ) {
    return tab;
  }
  return null;
}

export function adminOrdersIsArchivedTab(tab: string | null | undefined): boolean {
  return tab === "archived";
}

/**
 * Phones are stored as +923XXXXXXXXX. A typed phone (0300..., +92 300..., 92300...) is turned
 * into an ILIKE pattern on the national number so every format finds the order.
 */
export function phoneSearchVariants(term: string): string[] {
  const t = term.trim();
  if (!/^[+\d][\d\s\-+()]*$/.test(t)) return [];
  let digits = t.replace(/\D/g, "");
  if (digits.startsWith("0092")) digits = digits.slice(4);
  else if (digits.startsWith("92") && digits.length > 10) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.length >= 6 ? [`%${digits}%`] : [];
}

export function parseOrderSourceFilter(raw: string | null | undefined): OrderSource | null {
  return ORDER_SOURCES.find((s) => s === raw) ?? null;
}
