import { APP_VERSION } from '../constants/defaults';

export function getUpdateUrl(current: URL, latest: string): URL | null {
  if (!/^\d+\.\d+\.\d+$/.test(latest) || latest === APP_VERSION || current.searchParams.get('v') === latest) {
    return null;
  }
  const next = new URL(current.href);
  next.searchParams.set('v', latest);
  return next;
}

export async function checkPagesVersion() {
  if (location.origin !== 'https://lovest20018.github.io') return;

  // Never interrupt a user who has started working with in-memory data.
  const controller = new AbortController();
  const abort = () => controller.abort();
  const events = ['pointerdown', 'keydown', 'input', 'drop', 'paste'];
  for (const event of events) window.addEventListener(event, abort, true);
  const timeout = window.setTimeout(abort, 5000);
  try {
    const response = await fetch('./version.txt?t=' + Date.now(), {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return;
    const latest = (await response.text()).trim();
    const next = getUpdateUrl(new URL(location.href), latest);
    if (next && !controller.signal.aborted) location.replace(next.href);
  } catch {
    // The current single-file build still works without a network connection.
  } finally {
    clearTimeout(timeout);
    for (const event of events) window.removeEventListener(event, abort, true);
  }
}
