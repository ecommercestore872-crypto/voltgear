/** Estimated arrival, 4 to 5 working days from now (Pakistan time, Sundays skipped). */
export function deliveryEstimate(now: number): string {
  const day = new Date(now + 5 * 60 * 60 * 1000); // UTC fields now read as PKT
  const after = (workingDays: number) => {
    const d = new Date(day);
    for (let n = 0; n < workingDays; ) {
      d.setUTCDate(d.getUTCDate() + 1);
      if (d.getUTCDay() !== 0) n++;
    }
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  };
  return `${after(4)} to ${after(5)}`;
}
