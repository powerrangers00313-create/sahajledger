import { addMonths, format, setDate } from 'date-fns';

export function formatDDMMYYYY(date: Date): string {
  return format(date, 'dd/MM/yyyy');
}

/**
 * Computes the collection date for a given month number (1-indexed)
 * starting from `startDate` with a target `collectionDay` (1..28).
 */
export function getMonthCollectionDate(startDate: Date, monthNumber: number, collectionDay: number): Date {
  const base = addMonths(startDate, monthNumber - 1);
  const clampedDay = Math.min(Math.max(collectionDay, 1), 28);
  return setDate(base, clampedDay);
}
