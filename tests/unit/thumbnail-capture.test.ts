import { beforeEach, describe, expect, it, vi } from 'vitest';

// setThumbnail に何が渡されたかだけを見たいので storage 層ごと差し替える。
const { setThumbnail } = vi.hoisted(() => ({ setThumbnail: vi.fn() }));
vi.mock('@/shared/storage/thumbnails', () => ({ setThumbnail }));

// captureVisibleTab は device pixel で返る。Retina の 1440x900 は 2880x1800 に
// なり、JPEG q40 でも data URL は数百 KB。描画先は最大 180px 幅しかない。
const RETINA_W = 2880;
const RETINA_H = 1800;
const CAPTURED = `data:image/jpeg;base64,${'A'.repeat(400 * 1024)}`;

interface CanvasRecord {
  width: number;
  height: number;
  drawnAs: [number, number] | null;
}
let canvases: CanvasRecord[];
let bitmapSize: { width: number; height: number };
let closed: number;

class FakeOffscreenCanvas {
  private rec: CanvasRecord;
  constructor(width: number, height: number) {
    this.rec = { width, height, drawnAs: null };
    canvases.push(this.rec);
  }
  getContext(kind: string) {
    if (kind !== '2d') return null;
    return {
      drawImage: (_img: unknown, _x: number, _y: number, w: number, h: number) => {
        this.rec.drawnAs = [w, h];
      },
    };
  }
  async convertToBlob(opts: { type: string; quality: number }) {
    // 実際の JPEG 圧縮は再現できないので、縮小後の面積に比例した
    // ダミーバイト列を返して「小さくなったこと」を観測可能にする。
    const bytes = Math.round((this.rec.width * this.rec.height) / 40);
    return new Blob([new Uint8Array(bytes)], { type: opts.type });
  }
}

beforeEach(() => {
  canvases = [];
  closed = 0;
  bitmapSize = { width: RETINA_W, height: RETINA_H };
  setThumbnail.mockClear();

  vi.stubGlobal('chrome', {
    tabs: {
      get: vi.fn(async (tabId: number) => ({
        id: tabId,
        active: true,
        windowId: 1,
        discarded: false,
        url: 'https://example.com/',
      })),
      captureVisibleTab: vi.fn(async () => CAPTURED),
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ blob: async () => new Blob([new Uint8Array(16)]) })),
  );
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({
      width: bitmapSize.width,
      height: bitmapSize.height,
      close: () => {
        closed++;
      },
    })),
  );
  vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);
});

// windowId ごとのレート制限が module スコープに残るのでテスト間で別 window を使う
let nextWindowId = 100;
async function capture(): Promise<number> {
  const windowId = nextWindowId++;
  const { captureActiveTabThumbnail } = await import('@/background/thumbnail-capture');
  (chrome.tabs.get as ReturnType<typeof vi.fn>).mockImplementation(async (tabId: number) => ({
    id: tabId,
    active: true,
    windowId,
    discarded: false,
    url: 'https://example.com/',
  }));
  await captureActiveTabThumbnail(7, windowId);
  return windowId;
}

describe('thumbnail capture', () => {
  it('フル解像度のスクショをそのまま保存しない', async () => {
    await capture();
    expect(setThumbnail).toHaveBeenCalledTimes(1);
    const [, dataUrl] = setThumbnail.mock.calls[0] as [number, string];
    expect(dataUrl).not.toBe(CAPTURED);
    // 表示枠の 1/25 の面積に描くために数百 KB を運んでいたのが Ctrl+Q の
    // 初回押下が重かった原因。桁で小さくなっていることを担保する。
    expect(dataUrl.length).toBeLessThan(CAPTURED.length / 10);
  });

  it('アスペクト比を保ったまま長辺を縮める', async () => {
    await capture();
    expect(canvases).toHaveLength(1);
    const c = canvases[0]!;
    expect(c.width).toBe(384);
    expect(c.height).toBe(240); // 1800 * (384/2880)
    expect(c.drawnAs).toEqual([384, 240]);
  });

  it('元画像が上限より小さければ拡大しない', async () => {
    bitmapSize = { width: 300, height: 200 };
    await capture();
    const c = canvases[0]!;
    expect(c.width).toBe(300);
    expect(c.height).toBe(200);
  });

  it('ImageBitmap を解放する', async () => {
    await capture();
    expect(closed).toBe(1);
  });
});
