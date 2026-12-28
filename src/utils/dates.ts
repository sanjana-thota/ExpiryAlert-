import type { ExpiryStatus } from '../types';

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
export const EXPIRING_SOON_DAYS = 7;

/**
 * Pads a number to 2 digits (e.g. 4 -> "04").
 */
function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Returns today's local calendar date as "YYYY-MM-DD".
 * Avoids UTC conversion so negative/positive timezones never shift the date.
 */
export function getTodayDateString(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * Validates that a string is a real Gregorian calendar date in YYYY-MM-DD format.
 * Correctly handles leap years (e.g. 2024-02-29 is valid, 2025-02-29 and 2100-02-29 are invalid).
 */
export function isValidDateString(value: string): boolean {
  if (typeof value !== 'string') return false;
  const match = DATE_PATTERN.exec(value.trim());
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2199) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;

  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/**
 * Parses a valid "YYYY-MM-DD" string into numeric components.
 */
function parseDateParts(value: string): { year: number; month: number; day: number } {
  const match = DATE_PATTERN.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid calendar date string: ${value}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Calculates exact integer calendar days between two YYYY-MM-DD strings (toDate - fromDate).
 * Uses Date.UTC purely as a calendar-day counter so Daylight Saving Time transitions
 * (23-hour or 25-hour days) never introduce rounding or off-by-one errors.
 */
export function diffCalendarDays(fromDate: string, toDate: string): number {
  const from = parseDateParts(fromDate);
  const to = parseDateParts(toDate);

  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);

  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

/**
 * Determines expiry status from remaining calendar days.
 * - < 0: expired
 * - 0..7: expiring_soon (includes today)
 * - > 7: safe
 */
export function getExpiryStatus(daysRemaining: number): ExpiryStatus {
  if (daysRemaining < 0) return 'expired';
  if (daysRemaining <= EXPIRING_SOON_DAYS) return 'expiring_soon';
  return 'safe';
}

/**
 * Formats a YYYY-MM-DD string as a readable local date (e.g. "Dec 30, 2026").
 */
export function formatDisplayDate(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const { year, month, day } = parseDateParts(dateStr);
  const localDate = new Date(0);
  localDate.setFullYear(year, month - 1, day);
  localDate.setHours(0, 0, 0, 0);

  return localDate.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Returns a plain-English label for remaining days.
 */
export function formatRemainingText(daysRemaining: number): string {
  if (daysRemaining < 0) {
    const overdue = Math.abs(daysRemaining);
    return overdue === 1 ? 'Expired 1 day ago' : `Expired ${overdue} days ago`;
  }
  if (daysRemaining === 0) return 'Expires today';
  if (daysRemaining === 1) return '1 day left';
  return `${daysRemaining} days left`;
}

/**
 * Formats status enum into clean display label.
 */
export function getStatusLabel(status: ExpiryStatus): string {
  switch (status) {
    case 'expired':
      return 'Expired';
    case 'expiring_soon':
      return 'Expiring Soon';
    case 'safe':
      return 'Safe';
  }
}

/**
 * Formats an ISO timestamp into a short readable date for archived/used items.
 */
export function formatUsedDate(iso?: string): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
