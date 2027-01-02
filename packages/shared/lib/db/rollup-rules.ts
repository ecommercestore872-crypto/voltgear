/** True when the admin_customer_rollups view or table is not in the database yet (migration not applied). */
export function isMissingRollupView(error: { code?: string; message?: string } | null): boolean {
  const msg = error?.message ?? "";
  return (
    error?.code === "42P01" ||
    error?.code === "PGRST205" ||
    /admin_customer_rollups|could not find the table|schema cache/i.test(msg)
  );
}
