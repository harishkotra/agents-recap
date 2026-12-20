import { useCallback, useRef, useState } from 'react';
import type { TraceFile } from '../types';
import {
  filesFromDataTransfer,
  filesFromDirectoryPicker,
  filesFromInput,
  supportsDirectoryPicker,
} from '../lib/fs';
import { compact } from '../lib/format';

interface Props {
  onFiles: (files: TraceFile[]) => void;
  onDemo: () => void;
  onProgress: (files: number, bytes: number) => void;
  busy: boolean;
  error: string | null;
}

export function Landing({ onFiles, onDemo, onProgress, busy, error }: Props) {
  const dirInput = useRef<HTMLInputElement>(null);
  const bundleInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const openTraces = useCallback(async () => {
    if (busy) return;
    try {
      if (supportsDirectoryPicker()) {
        const files = await filesFromDirectoryPicker(onProgress);
        if (files.length) onFiles(files);
      } else {
        dirInput.current?.click();
      }
    } catch {
      /* user cancelled the picker */
    }
  }, [busy, onFiles, onProgress]);

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (busy) return;
      try {
        const files = await filesFromDataTransfer(e.dataTransfer, onProgress);
        if (files.length) onFiles(files);
      } catch {
        /* ignore */
      }
    },
    [busy, onFiles, onProgress]
  );

  return (
    <div
      className={`landing ${dragging ? 'is-dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="bg-blobs" aria-hidden>
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>

      <main className="landing-inner">
        <div className="wordmark" aria-label="Agent Recap">
          <span>AGENT</span>
          <span className="wordmark-2">RECAP</span>
        </div>
        <p className="tagline">
          Your year inside the terminal.
          <br />
          <em>Every session, every token, every agent.</em>
        </p>

        <div className="cta-row">
          <button className="btn btn-primary" onClick={openTraces} disabled={busy}>
            Open my traces
          </button>
          <button className="btn btn-ghost" onClick={onDemo} disabled={busy}>
            Try the demo
          </button>
        </div>

        <button className="bundle-link" onClick={() => bundleInput.current?.click()} disabled={busy}>
          or import a <code>recap-bundle.json</code> from the scanner
        </button>

        <p className="drop-hint">
          {dragging ? 'Drop it anywhere ✨' : 'Drag & drop your .claude / .codex / .continue folders anywhere'}
        </p>

        {error && <p className="error">{error}</p>}

        <div className="steps">
          <div className="step">
            <span className="step-n">01</span>
            <span>Point it at your local traces</span>
          </div>
          <div className="step">
            <span className="step-n">02</span>
            <span>Get your animated recap</span>
          </div>
          <div className="step">
            <span className="step-n">03</span>
            <span>Share the card</span>
          </div>
        </div>

        <p className="privacy">
          <span className="dot" /> 100% local · nothing uploaded · share links carry only a tiny summary in the URL
        </p>

        <p className="multi-machine">
          Multiple machines? Run <code>node bin/scan.mjs --out recap-bundle.json</code> on each and drop the bundles
          here.
        </p>

        <footer className="credits">
          <span>
            Built by{' '}
            <a href="https://harishkotra.me" target="_blank" rel="noreferrer">
              Harish Kotra
            </a>
          </span>
          <span className="credits-sep">·</span>
          <a href="https://dailybuild.xyz" target="_blank" rel="noreferrer">
            Checkout my other builds
          </a>
        </footer>
      </main>

      <input
        ref={dirInput}
        type="file"
        multiple
        hidden
        {...({ webkitdirectory: '' } as Record<string, string>)}
        onChange={async (e) => {
          if (!e.target.files) return;
          const files = await filesFromInput(e.target.files, onProgress);
          if (files.length) onFiles(files);
          e.target.value = '';
        }}
      />
      <input
        ref={bundleInput}
        type="file"
        accept="application/json,.json"
        multiple
        hidden
        onChange={async (e) => {
          if (!e.target.files) return;
          const files = await filesFromInput(e.target.files, onProgress);
          if (files.length) onFiles(files);
          e.target.value = '';
        }}
      />

      {busy && (
        <div className="busy" role="status">
          <span className="spinner" />
          <span>Reading your traces…</span>
        </div>
      )}
    </div>
  );
}

export function ProgressOverlay({ files, bytes, stage }: { files: number; bytes: number; stage: 'read' | 'parse' }) {
  return (
    <div className="busy-overlay" role="status">
      <span className="spinner big" />
      <p className="busy-title">{stage === 'parse' ? 'Crunching the numbers' : 'Reading your traces'}</p>
      {stage === 'read' && (
        <p className="busy-sub">
          {files} files · {compact(bytes)}B so far
        </p>
      )}
      <p className="busy-foot">Everything stays on this machine.</p>
    </div>
  );
}
