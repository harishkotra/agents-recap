import { classifyPath } from '../../shared/parsers/index.mjs';
import type { TraceFile } from '../types';

const MAX_FILE = 300 * 1024 * 1024;

export interface PickedFile {
  file: File;
  path: string;
}

/** Paths worth reading: known trace stores, or a recap bundle from the CLI. */
export function isCandidate(path: string): boolean {
  if (classifyPath(path)) return true;
  const p = path.toLowerCase();
  return p.endsWith('.json') && /(bundle|recap)/.test(p);
}

async function readPicked(picked: PickedFile[], onProgress?: (files: number, bytes: number) => void): Promise<TraceFile[]> {
  const out: TraceFile[] = [];
  let bytes = 0;
  const seen = new Set<string>();
  for (const { file, path } of picked) {
    if (seen.has(path) || !isCandidate(path) || file.size > MAX_FILE) continue;
    seen.add(path);
    try {
      const text = await file.text();
      bytes += file.size;
      out.push({ path, text, mtime: file.lastModified });
      onProgress?.(out.length, bytes);
    } catch {
      /* unreadable file – skip */
    }
  }
  return out;
}

export function pickedFromFileList(list: FileList | File[]): PickedFile[] {
  return Array.from(list).map((file) => ({
    file,
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}

export async function filesFromInput(list: FileList | File[], onProgress?: (files: number, bytes: number) => void) {
  return readPicked(pickedFromFileList(list), onProgress);
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function filesFromDirectoryPicker(onProgress?: (files: number, bytes: number) => void) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const root: any = await (window as any).showDirectoryPicker({ mode: 'read', id: 'agent-traces' });
  const picked: PickedFile[] = [];

  async function walk(dir: FileSystemDirectoryHandle, rel: string, depth: number): Promise<void> {
    if (depth > 7) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for await (const [name, handle] of (dir as any).entries() as AsyncIterable<[string, any]>) {
      if (name === 'node_modules' || name === '.git' || name === 'Library' || name === 'Applications') continue;
      const path = `${rel}/${name}`;
      if (handle.kind === 'directory') {
        await walk(handle as FileSystemDirectoryHandle, path, depth + 1);
      } else if (handle.kind === 'file' && isCandidate(`${root.name}${path}`)) {
        try {
          const file = await handle.getFile();
          picked.push({ file, path: `${root.name}${path}` });
        } catch {
          /* skip */
        }
      }
    }
  }

  await walk(root, '', 0);
  return readPicked(picked, onProgress);
}

export async function pickedFromDataTransfer(dt: DataTransfer): Promise<PickedFile[]> {
  const picked: PickedFile[] = [];
  const items = Array.from(dt.items || []);
  const entryItems = items.filter((i) => i.kind === 'file' && typeof i.webkitGetAsEntry === 'function');
  if (!entryItems.length) {
    return Array.from(dt.files).map((file) => ({ file, path: file.webkitRelativePath || file.name }));
  }
  async function walkEntry(entry: FileSystemEntry) {
    if (entry.isFile) {
      const file = await new Promise<File | null>((resolve) =>
        (entry as FileSystemFileEntry).file(resolve, () => resolve(null))
      );
      if (file) picked.push({ file, path: entry.fullPath.replace(/^\//, '') });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // readEntries returns chunks; keep reading until empty
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])));
        if (!batch.length) break;
        for (const child of batch) await walkEntry(child);
      }
    }
  }
  for (const item of entryItems) {
    const entry = item.webkitGetAsEntry();
    if (entry) await walkEntry(entry);
  }
  return picked;
}

export async function filesFromDataTransfer(dt: DataTransfer, onProgress?: (files: number, bytes: number) => void) {
  return readPicked(await pickedFromDataTransfer(dt), onProgress);
}
