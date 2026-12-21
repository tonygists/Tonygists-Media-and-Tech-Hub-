export type TimeOfDayGreeting = 'Good Morning' | 'Good Afternoon' | 'Good Evening';

const WAT_TIMEZONES = new Set([
  'Africa/Lagos',
  'Africa/Porto-Novo',
  'Africa/Douala',
  'Africa/Niamey',
  'Africa/Ndjamena',
  'Africa/Libreville',
  'Africa/Malabo',
  'Africa/Bangui',
  'Africa/Brazzaville',
  'Africa/Kinshasa',
  'Africa/Luanda',
]);

const IANA_ABBR_FALLBACKS: Record<string, string> = {
  'Africa/Johannesburg': 'SAST',
  'Africa/Harare': 'CAT',
  'Africa/Maputo': 'CAT',
  'Africa/Kigali': 'CAT',
  'Africa/Lusaka': 'CAT',
  'Africa/Nairobi': 'EAT',
  'Africa/Addis_Ababa': 'EAT',
  'Africa/Dar_es_Salaam': 'EAT',
  'Africa/Kampala': 'EAT',
  'Africa/Cairo': 'EET',
  'Africa/Accra': 'GMT',
  'Africa/Abidjan': 'GMT',
  'Africa/Dakar': 'GMT',
  'Europe/London': 'GMT',
  'Europe/Dublin': 'GMT',
  'Europe/Paris': 'CET',
  'Europe/Berlin': 'CET',
  'Europe/Madrid': 'CET',
  'Europe/Rome': 'CET',
  'Asia/Dubai': 'GST',
  'Asia/Kolkata': 'IST',
  'Asia/Calcutta': 'IST',
  'Asia/Tokyo': 'JST',
  'Asia/Singapore': 'SGT',
  'Asia/Shanghai': 'CST',
  'Australia/Sydney': 'AEST',
};

export function getGreetingByHour(hour: number): TimeOfDayGreeting {
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function extractUserFirstName(
  user: { displayName?: string | null; email?: string | null } | null | undefined,
  profileDisplayName?: string | null
): string {
  const rawName = (user?.displayName || profileDisplayName || '').trim();
  if (rawName) {
    const firstToken = rawName.split(/\s+/)[0]?.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9'-]+$/g, '') || '';
    if (firstToken) {
      return firstToken.charAt(0).toUpperCase() + firstToken.slice(1);
    }
  }

  const email = (user?.email || '').trim();
  if (email && email.includes('@')) {
    const localPart = email.split('@')[0];
    const token = localPart.split(/[._-]+/)[0]?.replace(/[^a-zA-Z0-9]/g, '') || '';
    if (token) {
      return token.charAt(0).toUpperCase() + token.slice(1);
    }
  }

  return 'User';
}

export function formatFullDashboardDate(date: Date, timeZone?: string): string {
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  };
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

export function formatLiveDigitalClock(date: Date, timeZone?: string): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    ...(timeZone ? { timeZone } : {}),
  };
  return new Intl.DateTimeFormat('en-US', options)
    .format(date)
    .replace(/[\u202F\u00A0]/g, ' ');
}

function formatUtcOffsetFromMinutes(offsetTotalMinutes: number): string {
  const sign = offsetTotalMinutes >= 0 ? '+' : '-';
  const absMins = Math.abs(offsetTotalMinutes);
  const hours = Math.floor(absMins / 60);
  const mins = absMins % 60;
  return mins === 0
    ? `UTC${sign}${hours}`
    : `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

function getOffsetMinutesForZone(date: Date, timeZone?: string): number {
  if (!timeZone) {
    return -date.getTimezoneOffset();
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    }).formatToParts(date);
    const tzValue = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    if (tzValue === 'GMT' || tzValue === 'UTC') return 0;
    const match = tzValue.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?/);
    if (match) {
      const sign = match[1] === '-' ? -1 : 1;
      const hours = parseInt(match[2], 10);
      const mins = match[3] ? parseInt(match[3], 10) : 0;
      return sign * (hours * 60 + mins);
    }
  } catch {
    // Fallback to device local offset below
  }
  return -date.getTimezoneOffset();
}

export function formatTimezoneLabel(date: Date, overrideTimeZone?: string): string {
  let detectedZone = overrideTimeZone;
  if (!detectedZone) {
    try {
      detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      detectedZone = undefined;
    }
  }

  const offsetMinutes = getOffsetMinutesForZone(date, overrideTimeZone);
  const utcLabel = formatUtcOffsetFromMinutes(offsetMinutes);

  if (detectedZone && WAT_TIMEZONES.has(detectedZone) && offsetMinutes === 60) {
    return 'WAT (UTC+1)';
  }

  let shortName = '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      ...(detectedZone ? { timeZone: detectedZone } : {}),
      timeZoneName: 'short',
    }).formatToParts(date);
    shortName = (parts.find((p) => p.type === 'timeZoneName')?.value || '').trim();
  } catch {
    shortName = '';
  }

  const isAlphaAbbr = /^[A-Z]{2,5}$/.test(shortName);
  if (isAlphaAbbr && !(shortName === 'GMT' && offsetMinutes !== 0)) {
    return `${shortName} (${utcLabel})`;
  }

  if (detectedZone && IANA_ABBR_FALLBACKS[detectedZone]) {
    return `${IANA_ABBR_FALLBACKS[detectedZone]} (${utcLabel})`;
  }

  if (detectedZone && detectedZone.includes('/')) {
    const city = detectedZone.split('/').pop()?.replace(/_/g, ' ');
    if (city) {
      return `${city} (${utcLabel})`;
    }
  }

  return utcLabel;
}

export function getGreetingHourInZone(date: Date, timeZone?: string): number {
  if (!timeZone) {
    return date.getHours();
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(date);
    const hourStr = parts.find((p) => p.type === 'hour')?.value;
    const parsed = hourStr ? parseInt(hourStr, 10) : NaN;
    if (!Number.isNaN(parsed)) {
      return parsed % 24;
    }
  } catch {
    // Fallback to device hour
  }
  return date.getHours();
}
