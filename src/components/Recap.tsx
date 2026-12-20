import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Recap } from '../types';
import { buildCards } from './cards';

const HOLD_MS = 320;

export function RecapDeck({
  recap,
  onRestart,
  initialIndex = 0,
}: {
  recap: Recap;
  onRestart: () => void;
  initialIndex?: number;
}) {
  const cards = useMemo(() => buildCards(recap, onRestart), [recap, onRestart]);
  const [index, setIndex] = useState(() => Math.max(0, Math.min(cards.length - 1, initialIndex)));
  const [paused, setPaused] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const downAt = useRef(0);
  const isLast = index === cards.length - 1;
  const card = cards[index];

  const go = useCallback(
    (n: number) => setIndex((v) => Math.max(0, Math.min(cards.length - 1, n ?? v + 1))),
    [cards.length]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setIndex((v) => Math.min(cards.length - 1, v + 1));
      } else if (e.key === 'ArrowLeft') {
        setIndex((v) => Math.max(0, v - 1));
      } else if (e.key === 'Home') {
        setIndex(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cards.length]);

  return (
    <div
      className="deck"
      style={{ '--accent': card.accent[0], '--accent2': card.accent[1] } as CSSProperties}
      onPointerDown={() => {
        downAt.current = Date.now();
        setPaused(true);
      }}
      onPointerUp={() => setPaused(false)}
      onPointerCancel={() => setPaused(false)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        if (Date.now() - downAt.current > HOLD_MS && downAt.current) return;
        if (e.clientX > window.innerWidth * 0.28) go(index + 1);
        else go(index - 1);
      }}
    >
      <div className="deck-glow" key={`glow-${index}`} aria-hidden />

      <div className="segs">
        {cards.map((c, i) => (
          <div
            key={c.key}
            className={`seg ${i < index ? 'done' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setIndex(i);
            }}
          >
            {i === index && c.duration > 0 && (
              <div
                key={index}
                className="seg-fill"
                style={{
                  animationDuration: `${c.duration}ms`,
                  animationPlayState: paused ? 'paused' : 'running',
                }}
                onAnimationEnd={() => setIndex((v) => Math.min(cards.length - 1, v + 1))}
              />
            )}
          </div>
        ))}
      </div>

      <div className="card" key={index}>
        {card.node}
      </div>

      <div className="deck-controls">
        <button
          className="ctrl"
          onClick={(e) => {
            e.stopPropagation();
            setPaused((p) => !p);
          }}
          aria-label={paused ? 'Play' : 'Pause'}
        >
          {paused ? '▶' : '❚❚'}
        </button>
        <button
          className="ctrl"
          onClick={(e) => {
            e.stopPropagation();
            setIndex(0);
          }}
          aria-label="Restart"
        >
          ↺
        </button>
      </div>

      <div className="deck-index">
        {index + 1} / {cards.length}
        {!isLast && <span className="deck-hint">tap to continue</span>}
      </div>
    </div>
  );
}
