export const OFFLINE_HTML_FILENAME = 'LovestSUB-offline.html';

export interface OfflineDownloadOutcome {
  ok: boolean;
  level: 'success' | 'info' | 'error';
  message: string;
}

/**
 * Downloads a clean, untouched copy of the self-contained single-file static HTML
 * when served over HTTP(S) (e.g., GitHub Pages). Never serializes live DOM or user YAML.
 */
export async function downloadOfflineSingleFile(): Promise<OfflineDownloadOutcome> {
  if (typeof window === 'undefined') {
    return { ok: false, level: 'error', message: '当前环境不支持离线下载' };
  }

  if (window.location.protocol === 'file:') {
    return {
      ok: true,
      level: 'info',
      message: '当前已在本地离线单文件运行，直接保存或复制当前 HTML 文件即可随时使用',
    };
  }

  try {
    const cleanUrl = new URL('./index.html', window.location.href);
    cleanUrl.searchParams.set('download', String(Date.now()));
    const response = await fetch(cleanUrl.toString(), { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const html = await response.text();
    const isDevServer = /<script[^>]+src=["']\/src\/main\.tsx["']/i.test(html);
    if (isDevServer || !/<script[^>]*type=["']module["'][^>]*>/i.test(html)) {
      return {
        ok: false,
        level: 'info',
        message: '当前为开发模式，请执行 npm run build 后使用 dist/index.html，或在 GitHub Pages / Release 下载离线版',
      };
    }

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = OFFLINE_HTML_FILENAME;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);

    return {
      ok: true,
      level: 'success',
      message: `已下载纯净离线单文件 ${OFFLINE_HTML_FILENAME}（不含任何个人订阅数据）`,
    };
  } catch {
    return {
      ok: false,
      level: 'error',
      message: '离线版下载失败，可前往 GitHub Releases 直接下载 LovestSUB-offline.html',
    };
  }
}
