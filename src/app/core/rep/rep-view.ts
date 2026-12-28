/** Small presentation helpers shared by the medical rep screens. */
export interface Named { id: string; nameEn: string; nameAr: string; code: string }

export const named = (list: Named[], id: string | null, lang: string): string => {
  const item = list.find((x) => x.id === id);
  return item ? (lang === 'ar' ? item.nameAr : item.nameEn) : '';
};

/** A yyyy-mm-dd day in words of the screen's language. */
export function formatDay(day: string, lang: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

/** ISO week number of the week that starts on this day (a week may start on Sunday, so the day after decides). */
export function weekNumber(weekStart: string): number {
  const d = new Date(Date.parse(`${weekStart}T00:00:00Z`) + 864e5);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
