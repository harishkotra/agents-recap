import { useEffect, useRef, useState } from 'react';
import type { SharePayload } from '../types';
import { inflateShare } from '../lib/share';
import { ShareCard } from './ShareCard';

export function SharedPage({ payload, onStart }: { payload: SharePayload; onStart: () => void }) {
  const recap = inflateShare(payload);
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / 1080);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="shared-page">
      <div className="shared-banner">
        <span className="dot" /> Shared recap · generated locally · nothing uploaded
      </div>
      <div className="shared-frame" ref={frameRef}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <ShareCard recap={recap} />
        </div>
      </div>
      <div className="shared-actions">
        <button className="btn btn-primary" onClick={onStart}>
          Make your own recap
        </button>
      </div>
      <p className="shared-note">
        This summary lives entirely in the link itself. No prompts, file names, project paths or machine names are
        stored on any server.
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
    </div>
  );
}
