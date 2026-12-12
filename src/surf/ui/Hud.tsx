'use client';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { Meter } from '@/retro/ui/Meter';
import { PIER_LIMIT } from '../game/PierRun';
import type { SurfHudState, SurfStore } from '../state/store';
import styles from './surf.module.css';

function LessonCard({ state, onSkip }: { state: SurfHudState; onSkip?: () => void }) {
  const { lesson, lessonLine, lessonBeat, side } = state;
  const right = (side === 'right') !== (lesson === 'correct');
  const arrow = right ? '▶' : '◀';
  const pump = lesson === 'pump';
  const flow = lesson === 'flow';
  const hold = lesson === 'turn' || lesson === 'correct';
  useEffect(() => {
    const skip = (e: KeyboardEvent) => {
      if (e.code === 'KeyK' && !e.repeat) onSkip?.();
    };
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [onSkip]);

  return (
    <div className={styles.lesson} data-testid="lesson" data-stage={lesson}>
      <div>
        <strong aria-live="polite">
          {hold ? 'HOLD ' + arrow + (lesson === 'correct' ? '  TRIM BACK' : '  TURN UP') :
            pump ? 'TAP ▲  PUMP' : flow ? 'GOOD RHYTHM!' : 'RELEASE NOW!'}
        </strong>
        <span>{hold ? 'Aim for green' : pump ? 'Once a second' : flow ? 'Link high and low turns for speed' : 'Let go to hold your line'}</span>
        {!flow ? (
          <div className={styles.aim} data-beat={pump}>
            <i style={{ left: (pump ? lessonBeat : side === 'right' ? lessonLine : 1 - lessonLine) * 100 + '%' }} />
            <b style={{ left: pump ? '80%' : side === 'right' ? '50%' : '28%', width: pump ? '20%' : '22%' }} />
          </div>
        ) : null}
      </div>
      <button onClick={onSkip} aria-label="Skip lesson">SKIP<span className={styles.legendKeys}> [K]</span></button>
    </div>
  );
}

function PierClock({ state }: { state: SurfHudState }) {
  const { elapsed, ghostGap, distance, landedAir, tubeTime } = state;
  const seconds = Math.max(0, PIER_LIMIT - elapsed);
  return (
    <div className={styles.clock} data-testid="pier-clock" data-urgent={seconds <= 8}>
      <div><strong>{seconds.toFixed(1)}s</strong> <span>{distance > 0 ? Math.ceil(distance) + ' M' : 'HOLD LINE'}</span></div>
      <div className={styles.target}>
        {tubeTime > 0 ? 'IN BARREL' : landedAir ? 'AIR ✓' : 'PIER RUN'}
        {ghostGap !== null ? <span> · {Math.abs(ghostGap) < 0.1 ? 'PB EVEN' : Math.abs(ghostGap).toFixed(1) + (ghostGap > 0 ? ' M BACK' : ' M AHEAD')}</span> : null}
      </div>
    </div>
  );
}

export function Hud({ store, onSkip }: { store: SurfStore; onSkip?: () => void }) {
  const state = useStore(store);
  const { score, pot, multiplier, comboRemaining, tubeTime, speedKmh, ticker, fastSection,
    pierAhead, pumpPrompt, pumpCount, pumpTube, phase, course, lesson } = state;
  const paused = phase === 'paused';
  return (
    <div className={styles.layer} aria-live="off" data-course={course}>
      <div className={styles.hudTop}>
        <div className={styles.scoreLine}>
          <div className={styles.score} data-testid="score">{score.toLocaleString('en-US')}</div>
          <div className={styles.speed} data-testid="speed">
            <span>{speedKmh} KM/H</span>
            <Meter value={speedKmh / 50} segments={14} label="Speed" />
          </div>
        </div>
        {pot > 0 ? (
          <div className={styles.combo} data-testid="combo">
            {pot.toLocaleString('en-US')} × {multiplier}
            <div className={styles.comboTime} role="meter" aria-label="Time to link the next trick" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(comboRemaining * 100)}>
              <i style={{ transform: 'scaleX(' + comboRemaining + ')' }} data-urgent={comboRemaining < 0.25} />
            </div>
          </div>
        ) : null}
        <div className={styles.ticker}>
          {ticker.slice(-4).reverse().map((t) => (
            <div key={t.id} className={styles.trick} data-neg={t.points < 0} data-bank={/^(BANKED|COMBO ×)/.test(t.text)}>
              {t.text} {t.points >= 0 ? `+${t.points}` : t.points}
            </div>
          ))}
        </div>
      </div>
      {course === 'pier' ? <PierClock state={state} /> : null}
      <div className={styles.notices}>
        {lesson ? <LessonCard state={state} onSkip={onSkip} /> : null}
        <div className={styles.flags}>
          {tubeTime > 0 ? <div className={styles.tube}>TUBE {tubeTime.toFixed(1)}s</div> : null}
          {fastSection ? <div className={styles.fast} data-testid="fast-section">⚡ FAST SECTION</div> : null}
          {pierAhead ? <div className={styles.pierAhead} data-testid="pier-ahead" data-tube={tubeTime > 0}>PIER AHEAD</div> : null}
        </div>
        {pumpPrompt && !lesson ? (
          <div key={pumpCount} className={styles.coach} data-testid="coach-pump" data-paused={paused}>
            <span className={styles.coachCall}>{pumpTube ? '▲ PUMP OUT!' : '▲ PUMP!'}</span> <span className={styles.coachKeys}>Press ↑</span>
            <span className={styles.coachTouch}>Tap ▲</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
