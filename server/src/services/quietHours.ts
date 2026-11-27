import { DateTime } from "luxon";

export interface QuietHoursConfig {
  enabled?: boolean;
  start: string; // HH:mm (e.g. "23:30")
  end: string;   // HH:mm (e.g. "07:30")
}

export function isQuietHours(
  date: Date,
  config: QuietHoursConfig,
  timezone: string = "Asia/Kolkata"
): boolean {
  if (config.enabled === false) {
    return false;
  }
  const dt = DateTime.fromJSDate(date).setZone(timezone);
  const [startHour, startMin] = config.start.split(":").map(Number);
  const [endHour, endMin] = config.end.split(":").map(Number);

  const currentMinutes = dt.hour * 60 + dt.minute;
  const startMinutes = startHour * 60 + startMin;
  const endMinutes = endHour * 60 + endMin;

  if (startMinutes > endMinutes) {
    // Crosses midnight, e.g. 23:30 to 07:30
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  } else {
    // Within same day, e.g. 01:00 to 06:00
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
}

export function getNextQuietEnd(
  date: Date,
  config: QuietHoursConfig,
  timezone: string = "Asia/Kolkata"
): Date {
  const dt = DateTime.fromJSDate(date).setZone(timezone);
  const [endHour, endMin] = config.end.split(":").map(Number);

  let target = dt.set({ hour: endHour, minute: endMin, second: 0, millisecond: 0 });
  if (target <= dt) {
    target = target.plus({ days: 1 });
  }
  return target.toJSDate();
}
