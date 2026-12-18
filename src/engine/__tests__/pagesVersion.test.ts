import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../../constants/defaults';
import { checkPagesVersion, getUpdateUrl } from '../../utils/pagesVersion';

describe('Pages version checks', () => {
  const site = 'https://lovest20018.github.io/LovesSub/';
  afterEach(() => vi.unstubAllGlobals());

  it('bypasses the old page URL and avoids redirect loops', () => {
    const page = new URL(site);
    expect(getUpdateUrl(page, APP_VERSION)).toBeNull();
    expect(getUpdateUrl(page, '<html>')).toBeNull();
    const next = getUpdateUrl(page, '99.0.0')!;
    expect(next.href).toBe(site + '?v=99.0.0');
    expect(getUpdateUrl(next, '99.0.0')).toBeNull();
  });

  it('does not request anything from offline builds', async () => {
    vi.stubGlobal('location', new URL('file:///offline.html'));
    vi.stubGlobal('fetch', vi.fn());
    await checkPagesVersion();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('leaves an in-progress import alone when the update check finishes', async () => {
    const replace = vi.fn();
    vi.stubGlobal('location', Object.assign(new URL(site), { replace }));
    vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('99.0.0')));
    const pending = checkPagesVersion();
    window.dispatchEvent(new Event('paste'));
    await pending;
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('version.txt?t='), expect.objectContaining({ cache: 'no-store' }));
    expect(replace).not.toHaveBeenCalled();
  });
});
