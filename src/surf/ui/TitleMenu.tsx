'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Panel } from '@/retro/ui/Panel';
import { RetroButton } from '@/retro/ui/RetroButton';
import { isBackToMenuKey } from '@/shared/input/backKey';
import { browserStorage } from '@/shared/storage';
import type { Side } from '../config';
import { bestLabel, PIER_LIMIT, type Course, type PierBest } from '../game/PierRun';
import { loadHighScores } from '../scoring/highScores';
import { HighScoreTable } from './HighScoreTable';
import { otherButtonFocused } from './menuFocus';
import styles from './surf.module.css';

export interface TitleMenuProps {
  initialSide: Side;
  initialCourse?: Course;
  onStart: (side: Side, course?: Course, lesson?: boolean) => void;
  guide?: boolean;
  onGuide?: (on: boolean) => void;
  best?: PierBest | null;
  ghost?: boolean;
  onGhost?: (on: boolean) => void;
  onMenu?: () => void;
}

export function TitleMenu({ initialSide, initialCourse = 'free', onStart, guide = true, onGuide, best, ghost, onGhost, onMenu }: TitleMenuProps) {
  const [side, setSide] = useState(initialSide);
  const [course, setCourse] = useState(initialCourse);
  const [standings, setStandings] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const scores = useMemo(() => loadHighScores(browserStorage()), []);
  const pier = course === 'pier';
  const drop = useCallback(() => {
    if (pier) onStart(side, 'pier');
    else onStart(side);
  }, [onStart, pier, side]);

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
      else if (e.key === 'ArrowUp') setCourse('free');
      else if (e.key === 'ArrowDown') setCourse('pier');
      else if (e.key.toLowerCase() === 'g' && !e.repeat) onGuide?.(!guide);
      else if (onMenu && isBackToMenuKey(e)) {
        e.preventDefault();
        onMenu();
      } else if (e.key === 'Enter') {
        if (e.repeat || otherButtonFocused(rootRef.current)) return;
        e.preventDefault();
        drop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drop, guide, onGuide, onMenu, standings]);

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
            <div className={styles.modes} role="group" aria-label="Surf mode" onMouseDown={(e) => e.preventDefault()}>
              <button aria-pressed={!pier} onClick={() => setCourse('free')}>FREE SURF</button>
              <button aria-pressed={pier} onClick={() => setCourse('pier')}>CRYSTAL PIER RUN</button>
            </div>
            <div className={styles.brief}>
              {pier ? (
                <>
                  <div className={styles.briefLine}>
                    <strong>SHOOT THE PIER · {PIER_LIMIT}s</strong>
                    {best ? <button className={styles.link} aria-pressed={ghost} onClick={() => onGhost?.(!ghost)}>GHOST {ghost ? 'ON' : 'OFF'}</button> : null}
                  </div>
                  <div className={styles.medals}>
                    <span data-medal="bronze" aria-label="Bronze · Clear the pier">Clear pier</span>
                    <span data-medal="silver" aria-label="Silver · Land an air and clear the pier">Land air + clear</span>
                    <span data-medal="gold" aria-label="Gold · Clear the pier inside the barrel">Barrel through</span>
                  </div>
                </>
              ) : (
                <>
                  <div className={styles.briefLine}>
                    <strong>RIDE FOR POINTS</strong>
                    {scores.length ? <button className={styles.link} onClick={() => setStandings(true)}>TOP 10</button> : null}
                  </div>
                  <p>Link turns, airs and tube rides to build a combo.</p>
                </>
              )}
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
              <button className={styles.drop} data-primary="true" aria-label="DROP IN" onClick={drop}>
                DROP IN <span aria-hidden>»</span>
              </button>
              {pier ? (
                <span className={styles.personal}>{best ? 'PB · ' + bestLabel(best) : 'SAME WAVE EVERY RUN'}</span>
              ) : (
                <button className={styles.practice} onClick={() => onStart(side, 'free', true)}>FIRST RIDE</button>
              )}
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
