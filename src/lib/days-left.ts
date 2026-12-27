/** Ten years or more is a key that never runs out (the Boss's own): "26667 days" told nobody anything. */
export const noEndDate = (days: number): boolean => days >= 3650;

/** "3 days left", "1 day left", or "No end date". Pure. */
export function daysLeftText(days: number): string {
  return noEndDate(days) ? "No end date" : `${days} day${days === 1 ? "" : "s"} left`;
}
