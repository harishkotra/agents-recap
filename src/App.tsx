import { useCallback, useEffect, useRef, useState } from 'react';
import { Landing, ProgressOverlay } from './components/Landing';
import { RecapDeck } from './components/Recap';
import { ShareCard } from './components/ShareCard';
import { SharedPage } from './components/SharedPage';
import { computeRecap, mergeBundles } from '../shared/stats.mjs';
import { parseTraceFiles } from '../shared/parsers/index.mjs';
import { decodePayload } from '../shared/share.mjs';
import { demoBundles } from './lib/demo';
import type { Recap, SharePayload, TraceFile } from './types';

type Phase = { k: 'landing' } | { k: 'recap'; recap: Recap };

export default function App() {
  const [phase, setPhase] = useState<Phase>({ k: 'landing' });
  const [share, setShare] = useState<SharePayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<'read' | 'parse'>('read');
  const [progress, setProgress] = useState({ files: 0, bytes: 0 });
  const [error, setError] = useState<string | null>(null);

  // A share link carries the whole (sanitized) summary in the URL fragment.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#r=')) return;
    void decodePayload(hash.slice(3)).then((p) => {
      if (p) setShare(p as SharePayload);
      else setError('That share link looks broken or incomplete.');
    });
  }, []);

  const onProgress = useCallback((files: number, bytes: number) => setProgress({ files, bytes }), []);

  const loadFiles = useCallback(async (files: TraceFile[]) => {
    setError(null);
    setStage('read');
    setBusy(true);
    await new Promise((r) => setTimeout(r, 60));
    setStage('parse');
    try {
      const parsed = parseTraceFiles(files);
      const bundled = mergeBundles(parsed.bundles);
      const sessions = [...parsed.sessions, ...bundled.sessions];
      if (!sessions.length) {
        setError('No agent traces found in there. Pick your home folder (or a .claude / .codex folder), or run the scanner CLI.');
        setBusy(false);
        return;
      }
      setPhase({ k: 'recap', recap: computeRecap(sessions) as unknown as Recap });
    } catch (e) {
      setError(`Could not parse those traces: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, []);

  const onDemo = useCallback(async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 60));
    const bundled = mergeBundles(demoBundles());
    setPhase({ k: 'recap', recap: computeRecap(bundled.sessions) as unknown as Recap });
    setBusy(false);
  }, []);

  // ?demo opens the demo recap immediately (handy for testing and sharing).
  // ?bundle=<url> loads a recap bundle straight from a URL.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current) return;
    if (window.location.hash.startsWith('#r=')) return;
    const query = new URLSearchParams(window.location.search);
    const bundleUrl = query.get('bundle');
    if (bundleUrl) {
      autoStarted.current = true;
      void (async () => {
        setError(null);
        setBusy(true);
        try {
          const res = await fetch(bundleUrl);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          const bundled = mergeBundles([data]);
          if (!bundled.sessions.length) throw new Error('the bundle has no sessions');
          setPhase({ k: 'recap', recap: computeRecap(bundled.sessions) as unknown as Recap });
        } catch (e) {
          setError(`Could not load ${bundleUrl}: ${(e as Error).message}`);
          setBusy(false);
        }
      })();
    } else if (query.has('demo')) {
      autoStarted.current = true;
      void onDemo();
    }
  }, [onDemo]);

  if (share) {
    return (
      <SharedPage
        payload={share}
        onStart={() => {
          window.history.replaceState(null, '', window.location.pathname);
          setShare(null);
        }}
      />
    );
  }

  if (phase.k === 'recap') {
    const query = new URLSearchParams(window.location.search);
    const card = Number(query.get('card') || 0) || 0;
    if (query.has('export')) {
      return (
        <div style={{ background: '#07070b', minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
          <ShareCard recap={phase.recap} />
        </div>
      );
    }
    return <RecapDeck recap={phase.recap} onRestart={() => setPhase({ k: 'landing' })} initialIndex={card} />;
  }

  return (
    <>
      <Landing
        onFiles={loadFiles}
        onDemo={onDemo}
        onProgress={onProgress}
        busy={busy}
        error={error}
      />
      {busy && <ProgressOverlay files={progress.files} bytes={progress.bytes} stage={stage} />}
    </>
  );
}
