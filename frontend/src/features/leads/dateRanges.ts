export type DurationKey =
  | 'all'
  | 'today'
  | 'last_30'
  | 'this_month'
  | 'last_month'
  | 'last_90'
  | 'last_6_months'
  | 'last_1_year'
  | 'custom';

export const DURATION_OPTIONS: { value: DurationKey; label: string }[] = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'last_30', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_90', label: 'Last 90 Days' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'last_1_year', label: 'Last 1 Year' },
  { value: 'custom', label: 'Custom Range' },
];

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function startOfNextDay(d: Date): Date {
  const x = startOfDay(d);
  x.setDate(x.getDate() + 1);
  return x;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Returns inclusive-from / exclusive-to ISO strings for API filtering. */
export function rangeForDuration(
  key: DurationKey,
  customFrom?: string,
  customTo?: string
): { from?: string; to?: string } {
  const now = new Date();

  if (key === 'all') return {};

  if (key === 'custom') {
    const from = customFrom ? startOfDay(new Date(customFrom)).toISOString() : undefined;
    const to = customTo ? startOfNextDay(new Date(customTo)).toISOString() : undefined;
    return { from, to };
  }

  if (key === 'today') {
    return { from: startOfDay(now).toISOString(), to: startOfNextDay(now).toISOString() };
  }

  if (key === 'last_30') {
    const from = startOfDay(now);
    from.setDate(from.getDate() - 29);
    return { from: from.toISOString(), to: startOfNextDay(now).toISOString() };
  }

  if (key === 'this_month') {
    return { from: startOfMonth(now).toISOString(), to: startOfNextDay(now).toISOString() };
  }

  if (key === 'last_month') {
    const firstThis = startOfMonth(now);
    const firstLast = new Date(firstThis.getFullYear(), firstThis.getMonth() - 1, 1);
    return { from: firstLast.toISOString(), to: firstThis.toISOString() };
  }

  if (key === 'last_90') {
    const from = startOfDay(now);
    from.setDate(from.getDate() - 89);
    return { from: from.toISOString(), to: startOfNextDay(now).toISOString() };
  }

  if (key === 'last_6_months') {
    const from = startOfDay(now);
    from.setMonth(from.getMonth() - 6);
    return { from: from.toISOString(), to: startOfNextDay(now).toISOString() };
  }

  if (key === 'last_1_year') {
    const from = startOfDay(now);
    from.setFullYear(from.getFullYear() - 1);
    return { from: from.toISOString(), to: startOfNextDay(now).toISOString() };
  }

  return {};
}
