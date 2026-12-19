import { Capacitor, CapacitorHttp } from '@capacitor/core';

/** Clean up a calendar link the user pasted: webcal:// works, full URL is assumed. */
export function normalizeIcsUrl(raw: string): string {
  let url = raw.trim();
  if (!url) return '';
  if (url.startsWith('webcal://')) url = `https://${url.slice('webcal://'.length)}`;
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url;
}

/** Friendly feed name from a calendar link when the user leaves the name empty. */
export function feedNameFromUrl(raw: string): string {
  const url = normalizeIcsUrl(raw);
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
    const cleaned = decodeURIComponent(path)
      .replace(/\.ics$/i, '')
      .replace(/[+_%20]+/g, ' ')
      .trim();
    if (cleaned && cleaned.length <= 28) return cleaned.slice(0, 28);
    return parsed.hostname.replace(/^www\./, '').slice(0, 28) || 'Calendar';
  } catch {
    return 'Calendar';
  }
}

/**
 * Download the text of an .ics link. On Android the native HTTP client is used
 * so calendar servers without browser CORS headers still work. In a browser it
 * falls back to fetch() and reports a friendly message when CORS blocks it.
 */
export async function fetchIcsText(rawUrl: string): Promise<string> {
  const url = normalizeIcsUrl(rawUrl);
  if (!/^https?:\/\//i.test(url)) throw new Error('Enter a calendar link that starts with https://');

  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      headers: { Accept: 'text/calendar, text/plain, */*' },
      connectTimeout: 20000,
      readTimeout: 30000,
    });
    if (res.status < 200 || res.status >= 400) {
      throw new Error(`The calendar server replied with status ${res.status}. Check that the link is public.`);
    }
    if (typeof res.data === 'string') return res.data;
    if (res.data && typeof res.data === 'object') return JSON.stringify(res.data);
    throw new Error('The calendar link did not return calendar data.');
  }

  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: 'text/calendar, text/plain, */*' } });
  } catch {
    throw new Error('Could not reach that calendar link. Check the link and your internet connection.');
  }
  if (!res.ok) throw new Error(`The calendar server replied with status ${res.status}. Check that the link is public.`);
  return res.text();
}
