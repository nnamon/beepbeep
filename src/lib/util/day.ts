/** Days since 1 Jan 1970 in local time. */
export function localDay(t = Date.now()): number {
  return Math.floor((t - new Date(t).getTimezoneOffset() * 60_000) / 864e5);
}
