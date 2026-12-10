import type { YTMusicSessionSummary } from '../types/music';

export type GreetingPeriod = 'morning' | 'noon' | 'afternoon' | 'night';

export interface HomeGreetingInfo {
  text: string;
  label: string;
  firstName: string | null;
  period: GreetingPeriod;
}

const GENERIC_ACCOUNT_LABELS = new Set([
  'akun youtube music',
  'akun yt music',
  'youtube music',
  'yt music',
  'guest',
  'tamu',
  'user',
  'pengguna',
]);

/**
 * Resolves Indonesian time-aware greeting bucket from 24-hour clock.
 */
export function getGreetingSlot(hour: number): { label: string; period: GreetingPeriod } {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 4 && h < 11) return { label: 'Selamat Pagi', period: 'morning' };
  if (h >= 11 && h < 15) return { label: 'Selamat Siang', period: 'noon' };
  if (h >= 15 && h < 19) return { label: 'Selamat Sore', period: 'afternoon' };
  return { label: 'Selamat Malam', period: 'night' };
}

/**
 * Extracts a clean first name / panggilan when the user is signed in with a non-blank real name.
 * Returns null for guests or placeholder account labels.
 */
export function extractFirstName(session?: YTMusicSessionSummary | null): string | null {
  if (!session?.isSignedIn) return null;
  const raw = String(session.profile?.displayName ?? '').trim();
  if (!raw) return null;
  if (GENERIC_ACCOUNT_LABELS.has(raw.toLowerCase())) return null;

  const cleaned = raw.replace(/^@+/, '').trim();
  if (!cleaned) return null;
  const token = cleaned.split(/[\s,|/•·]+/)[0]?.trim() || '';
  if (!token) return null;
  return token.slice(0, 24);
}

/**
 * Formats the Home greeting:
 * - Signed in with displayName: "Selamat Malam, Hanan"
 * - Guest or blank displayName: "Selamat Malam"
 */
export function formatHomeGreeting(
  session?: YTMusicSessionSummary | null,
  date: Date = new Date()
): HomeGreetingInfo {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const { label, period } = getGreetingSlot(safeDate.getHours());
  const firstName = extractFirstName(session);
  return {
    text: firstName ? `${label}, ${firstName}` : label,
    label,
    firstName,
    period,
  };
}
