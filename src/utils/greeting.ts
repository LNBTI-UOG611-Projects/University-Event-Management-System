/**
 * Return a time-of-day greeting based on local browser time:
 * - 05:00 – 11:59 -> "Good morning"
 * - 12:00 – 16:59 -> "Good afternoon"
 * - 17:00 – 04:59 -> "Good evening"
 */
export function getTimeGreeting(date: Date = new Date()): 'Good morning' | 'Good afternoon' | 'Good evening' {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatTimeGreeting(name?: string, fallback = 'Member', date?: Date): string {
  return `${getTimeGreeting(date)}, ${name?.trim() || fallback}`;
}
