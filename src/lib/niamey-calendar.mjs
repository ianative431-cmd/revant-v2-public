// Niamey uses UTC+1 throughout the year. Keep date boundaries independent of the device.
export const DAY_MS = 86_400_000;
const OFFSET = 3_600_000;
export function dayStart(instant) {
  return Math.floor((Number(instant) + OFFSET) / DAY_MS) * DAY_MS - OFFSET;
}

export function periodKey(instant, unit = "day") {
  const date = new Date(Number(instant) + OFFSET);
  if (unit === "week") date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  if (unit === "month") date.setUTCDate(1);
  return date.toISOString().slice(0, 10);
}
