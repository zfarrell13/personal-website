'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Panel } from '@/retro/ui/Panel';
import { RetroButton } from '@/retro/ui/RetroButton';
import { isBackToMenuKey } from '@/shared/input/backKey';
import { browserStorage } from '@/shared/storage';
import type { Side } from '../config';
import { loadHighScores } from '../scoring/highScores';
import { HighScoreTable } from './HighScoreTable';
import { otherButtonFocused } from './menuFocus';
import styles from './surf.module.css';

export interface TitleMenuProps {
  initialSide: Side;
  onStart: (side: Side) => void;
  guide?: boolean;
  onGuide?: (on: boolean) => void;
  onMenu?: () => void;
}

export function TitleMenu({ initialSide, onStart, guide = true, onGuide, onMenu }: TitleMenuProps) {
  const [side, setSide] = useState(initialSide);
  const [standings, setStandings] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const scores = useMemo(() => loadHighScores(browserStorage()), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (standings) {
        if (isBackToMenuKey(e)) {
          e.preventDefault();
          setStandings(false);
        }
        return;
      }
      if (e.key === 'ArrowLeft') setSide('left');
      else if (e.key === 'ArrowRight') setSide('right');
      else if (e.key.toLowerCase() === 'g' && !e.repeat) onGuide?.(!guide);
      else if (onMenu && isBackToMenuKey(e)) {
        e.preventDefault();
        onMenu();
      } else if (e.key === 'Enter') {
        if (e.repeat || otherButtonFocused(rootRef.current)) return;
        e.preventDefault();
        onStart(side);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart, side, guide, onGuide, onMenu, standings]);

  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>('[data-primary="true"]')?.focus({ preventScroll: true });
  }, [standings]);

  return (
    <div className={`${styles.center} ${styles.titleScreen}`} ref={rootRef} role="dialog" aria-label="ZF Pro Surfer title menu">
      {onMenu && !standings ? <RetroButton className={styles.menuBack} onClick={onMenu}>◀ MENU</RetroButton> : null}
      {standings ? (
        <Panel title="TOP 10" className={styles.standings}>
          <HighScoreTable scores={scores} highlight={-1} />
          <RetroButton data-primary="true" onClick={() => setStandings(false)}>BACK</RetroButton>
        </Panel>
      ) : (
        <div className={styles.startGrid}>
          <div className={styles.wordmark}>
            <div className={styles.location}>WRIGHTSVILLE BEACH <span>·</span> NC</div>
            <h1 className={styles.title}>ZF PRO SURFER</h1>
          </div>
          <div className={styles.console}>
            <div className={styles.brief}>
              <div className={styles.briefLine}>
                <strong>FREE SURF</strong>
                {scores.length ? <button className={styles.link} onClick={() => setStandings(true)}>TOP 10</button> : null}
              </div>
              <p>Turn up the face, release, then pump for speed.</p>
            </div>
            <div className={styles.settings}>
              <div role="group" aria-label="Select break">
                <span>BREAK</span>
                <button aria-pressed={side === 'left'} data-active={side === 'left'} onClick={() => setSide('left')}>LEFT</button>
                <button aria-pressed={side === 'right'} data-active={side === 'right'} onClick={() => setSide('right')}>RIGHT</button>
              </div>
              <div role="group" aria-label="Guide">
                <span>GUIDE</span>
                <button aria-pressed={guide} aria-label="GUIDE ON" onClick={() => onGuide?.(true)}>ON</button>
                <button aria-pressed={!guide} aria-label="GUIDE OFF" onClick={() => onGuide?.(false)}>OFF</button>
              </div>
            </div>
            <div className={styles.startActions}>
              <button className={styles.drop} data-primary="true" aria-label="DROP IN" onClick={() => onStart(side)}>
                DROP IN <span aria-hidden>»</span>
              </button>
            </div>
          </div>
          <div className={styles.legendPlate}>
            <span className={styles.legendKeys}>← → Turn / spin · ↑ Pump · ↓ Stall · Space Ollie · WASD Grab · Esc Pause</span>
            <span className={styles.legendTouch}>◀ ▶ Turn / spin · ▲ Pump · ▼ Stall · Hold OLLIE and release to jump</span>
          </div>
        </div>
      )}
    </div>
  );
}
