import { setThumbnail } from '@/shared/storage/thumbnails';

// captureVisibleTab のレート制限 (~2 回/秒) に合わせて、最後のキャプチャ
// から十分な間隔を空けてから次を撮る。
const MIN_CAPTURE_INTERVAL_MS = 600;
const lastCaptureAtByWindow = new Map<number, number>();

function canCaptureUrl(url: string | undefined): boolean {
  if (!url) return false;
  // Chrome の特殊 URL は protocol prefix で判定 (これらは host 概念がない)
  if (url.startsWith('chrome://')) return false;
  if (url.startsWith('chrome-extension://')) return false;
  if (url.startsWith('devtools://')) return false;
  if (url.startsWith('about:')) return false;
  if (url.startsWith('view-source:')) return false;
  // Web Store はホスト名で厳密判定する。url.startsWith('https://...') 形式だと
  // 'https://chromewebstore.google.com.evil.com' のような host 偽装で bypass
  // できてしまう (CodeQL: js/incomplete-url-substring-sanitization)。
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.hostname === 'chromewebstore.google.com') return false;
  if (parsed.hostname === 'chrome.google.com' && parsed.pathname.startsWith('/webstore')) {
    return false;
  }
  return true;
}

// 描画先は横レイアウトのカードが最大 180px 幅。DPR 2 の Retina を見込んで
// その倍を上限にする。captureVisibleTab は device pixel (Retina で 2880px 幅)
// で返るため、縮小しないと表示面積の約 25 倍のバイト列を storage 書き込み・
// SW→CS の IPC・ページのメインスレッドでの JPEG デコードに通すことになる。
const MAX_WIDTH = 384;
const QUALITY = 0.7;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

async function downscale(dataUrl: string): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, MAX_WIDTH / bitmap.width);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    ctx.drawImage(bitmap, 0, 0, width, height);
    const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY });
    return await blobToDataUrl(out);
  } finally {
    bitmap.close();
  }
}

export async function captureActiveTabThumbnail(tabId: number, windowId: number): Promise<void> {
  const now = Date.now();
  const lastCaptureAt = lastCaptureAtByWindow.get(windowId) ?? 0;
  if (now - lastCaptureAt < MIN_CAPTURE_INTERVAL_MS) return;

  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active || tab.windowId !== windowId || tab.discarded) return;
    if (!canCaptureUrl(tab.url)) return;

    lastCaptureAtByWindow.set(windowId, now);
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
      format: 'jpeg',
      quality: 40,
    });
    if (!dataUrl) return;
    // 縮小に失敗したら保存しない。フル解像度をそのまま置くと Ctrl+Q 初回の
    // 重さが黙って戻り、しかも storage が小さいままなので気づけなくなる。
    let thumbnail: string;
    try {
      thumbnail = await downscale(dataUrl);
    } catch (err) {
      console.warn('[Tab Zen] thumbnail downscale failed', err);
      return;
    }
    await setThumbnail(tabId, thumbnail);
  } catch {
    // capture 不可 (chrome:// / 権限不足 / rate limit) は握りつぶす
  }
}
