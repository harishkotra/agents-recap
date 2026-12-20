import { toPng } from 'html-to-image';

export const SHARE_W = 1080;
export const SHARE_H = 1920;

export async function capturePng(node: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  const dataUrl = await toPng(node, {
    width: SHARE_W,
    height: SHARE_H,
    pixelRatio: 1,
    backgroundColor: '#07070b',
    cacheBust: true,
  });
  const res = await fetch(dataUrl);
  return res.blob();
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareOrDownload(blob: Blob, name: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'My agent recap' });
      return 'shared';
    } catch {
      /* user cancelled – fall through to download */
    }
  }
  downloadBlob(blob, name);
  return 'downloaded';
}
