'use client';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { Panel } from '@/retro/ui/Panel';
import { RetroButton } from '@/retro/ui/RetroButton';
import type { RunSummary, SurfStore } from '../state/store';
import styles from './surf.module.css';

export function Underwater({ store }: { store: SurfStore }) {
  const on = useStore(store, (s) => s.underwater && s.phase === 'playing');
  return on ? <div className={styles.underwater} aria-hidden /> : null;
}

export function PauseMenu({ onResume, onAgain, onQuit }: { onResume: () => void; onAgain?: () => void; onQuit: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.querySelector<HTMLElement>('[data-primary="true"]')?.focus(), []);
  return (
    <div className={styles.center} ref={ref} role="dialog" aria-label="Paused">
      <Panel title="PAUSED" className={styles.pausePanel}>
        <div className={styles.tips}>
          <div><b>TURN</b> Release to hold your line. Link high and low turns for speed.</div>
          <div><b>BARREL</b> Hold ▼ to stall. Tap ▲ once a second to race out.</div>
          <div><b>AIR</b> Release a carve at the lip or hold <span className={styles.legendKeys}>Space</span><span className={styles.legendTouch}>OLLIE</span> and release.</div>
          <div><b>TRICKS</b> Spin with ◀ ▶. Hold one grab. Land straight or backwards.</div>
        </div>
        <div className={styles.row}>
          <RetroButton data-primary="true" onClick={onResume}>RESUME (ESC)</RetroButton>
          {onAgain ? <RetroButton onClick={onAgain}>RETRY</RetroButton> : null}
          <RetroButton onClick={onQuit}>QUIT TO TITLE</RetroButton>
        </div>
      </Panel>
    </div>
  );
}

export function Replay({ run, onSkip, onAgain }: { run: RunSummary; onSkip: () => void; onAgain: () => void }) {
  const skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    skip.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat && e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);
  return (
    <div className={styles.replay} data-testid="pier-replay">
      <div className={styles.film}>
        <strong>REPLAY</strong>
        <span data-medal={run.pier?.medal}>{run.pier?.medal?.toUpperCase()} · {run.durationSec.toFixed(2)}s</span>
      </div>
      <div className={styles.row}>
        <button ref={skip} className={styles.practice} onClick={onSkip}>SKIP REPLAY</button>
        <button className={styles.drop} onClick={onAgain}>RETRY</button>
      </div>
    </div>
  );
}
