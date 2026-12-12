'use client';
import { useEffect, useRef, useState } from 'react';
import { Panel } from '@/retro/ui/Panel';
import { RetroButton } from '@/retro/ui/RetroButton';
import { browserStorage } from '@/shared/storage';
import { bestLabel } from '../game/PierRun';
import type { WipeoutReason } from '../physics/events';
import { insertHighScore, loadHighScores, qualifies, sanitizeInitials, saveHighScores, type HighScore } from '../scoring/highScores';
import type { RunSummary } from '../state/store';
import { HighScoreTable } from './HighScoreTable';
import { otherButtonFocused } from './menuFocus';
import styles from './surf.module.css';

const REASONS: Record<WipeoutReason, string> = {
  swallowed: 'SWALLOWED BY THE BARREL',
  badLanding: 'BLEW THE LANDING',
  whitewater: 'LANDED IN THE WHITEWATER',
  closedOut: 'CLOSED OUT',
  pierd: "PIER'D",
};
const A = 'A'.charCodeAt(0);

const HINT: Record<WipeoutReason, string> = {
  swallowed: 'Turn up the face, release, then pump once a second.',
  badLanding: 'Let go of the spin sooner. Land straight or backwards.',
  whitewater: 'Jump farther down the line, away from the foam.',
  closedOut: 'Pump early and stay ahead of the peak.',
  pierd: 'Stay high on the face and run parallel to the wave.',
};

export function Results({ run, onAgain, onTitle, onReplay }: { run: RunSummary; onAgain: () => void; onTitle: () => void; onReplay?: () => void }) {
  const [scores, setScores] = useState<HighScore[]>(() => run.pier ? [] : loadHighScores(browserStorage()));
  const [entering, setEntering] = useState(() => !run.pier && qualifies(scores, run.score));
  const [letters, setLetters] = useState([0, 0, 0]);
  const [cursor, setCursor] = useState(0);
  const [rank, setRank] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  // Arrow keys held from the run must not spin the initials: wait for a fresh (non-repeat) keydown.
  const armed = useRef(false);

  const save = () => {
    const initials = sanitizeInitials(String.fromCharCode(...letters.map((v) => v + A)));
    const res = insertHighScore(scores, { initials, score: run.score, side: run.side, date: new Date().toISOString().slice(0, 10) });
    saveHighScores(browserStorage(), res.list);
    setScores(res.list);
    setRank(res.rank);
    setEntering(false);
  };
  /** A touch / mouse step on letter `i` (the ▲ ▼ buttons); it takes the cursor with it. */
  const stepLetter = (i: number, d: 1 | 25) => {
    setCursor(i);
    setLetters((l) => l.map((v, j) => (j === i ? (v + d) % 26 : v)));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat) armed.current = true;
      if (entering) {
        if (e.repeat && !armed.current && e.key.startsWith('Arrow')) return;
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const d = e.key === 'ArrowUp' ? 1 : 25;
          setLetters((l) => l.map((v, i) => (i === cursor ? (v + d) % 26 : v)));
        } else if (e.key === 'ArrowLeft') setCursor((c) => Math.max(0, c - 1));
        else if (e.key === 'ArrowRight') setCursor((c) => Math.min(2, c + 1));
        else if (/^[a-z]$/i.test(e.key)) {
          const v = e.key.toUpperCase().charCodeAt(0) - A;
          setLetters((l) => l.map((x, i) => (i === cursor ? v : x)));
          setCursor((c) => Math.min(2, c + 1));
        } else if (e.key === 'Enter') {
          if (otherButtonFocused(rootRef.current)) return;
          e.preventDefault();
          if (e.repeat) return;
          save();
        } else if (e.key === 'Escape' && !e.repeat) setEntering(false);
        return;
      }
      if (e.key === 'Enter') {
        if (e.repeat || otherButtonFocused(rootRef.current)) return;
        e.preventDefault();
        onAgain();
      } else if (e.key === 'Escape' && !e.repeat) onTitle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entering, cursor, letters, scores, run, onAgain, onTitle]);

  // Focus the primary action once initials are done (or immediately if none), else the dialog itself.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    (entering ? root : root.querySelector<HTMLElement>('[data-primary="true"]') ?? root).focus();
  }, [entering]);

  const headline = run.end === 'cleared' ? 'SHOT THE PIER' : run.end === 'timeout' ? 'TIME UP' :
    run.end === 'kickedOut' ? 'KICKED OUT' : `WIPEOUT — ${run.wipeoutReason ? REASONS[run.wipeoutReason] : ''}`;
  const medal = run.pier?.medal;
  const tip = run.wipeoutReason ? HINT[run.wipeoutReason] :
    medal === 'bronze' ? 'For silver, land an air before you clear the pier.' :
    medal === 'silver' ? 'For gold, stall into the barrel before the pier.' :
    medal === 'gold' ? 'You rode through the pier inside the barrel.' :
    run.end === 'timeout' ? 'Pump down the line and clear the pier in 40 seconds.' :
    'Turn back down the face before you leave the shoulder.';

  return (
    <div className={`${styles.center} ${styles.resultsScreen}`} ref={rootRef} role="dialog" aria-label="Run results" tabIndex={-1}>
      <div className={`${styles.menu} ${entering || scores.length > 0 ? styles.results : ''}`}>
        <div className={styles.resultSide}>
          <Panel title={headline} className={`${styles.compact} ${styles.resultInfo}`}>
            {run.pier ? (
              <div className={styles.podium}>
                <strong data-medal={medal ?? undefined}>{medal?.toUpperCase() ?? 'PIER RUN'} · {run.durationSec.toFixed(2)}s</strong>
                {run.pier.newBest ? <span>PERSONAL BEST!</span> : run.pier.best ? <span>PB · {bestLabel(run.pier.best)}</span> : null}
              </div>
            ) : null}
            <p className={styles.score} data-testid="final-score">{run.score.toLocaleString('en-US')}</p>
            <p className={styles.legend}>
              BEST COMBO {run.bestCombo.toLocaleString('en-US')} · LONGEST TUBE {run.longestTube.toFixed(1)}s · TRICKS {run.tricks}{!run.pier ? ' · RIDE ' + run.durationSec.toFixed(0) + 's' : ''}
            </p>
            <p className={styles.hint}>{tip}</p>
          </Panel>
          {entering ? null : (
            <div className={`${styles.row} ${styles.resultButtons}`}>
              <RetroButton data-primary="true" onClick={onAgain}>GO AGAIN (ENTER)</RetroButton>
              {medal && onReplay ? <RetroButton onClick={onReplay}>REPLAY</RetroButton> : null}
              <RetroButton onClick={onTitle}>TITLE (ESC)</RetroButton>
            </div>
          )}
        </div>
        {entering ? (
          <Panel title="NEW HIGH SCORE — ENTER INITIALS" className={styles.compact}>
            <div className={styles.initialsPad}>
              <div className={styles.initialArrows}>
                {letters.map((_, i) => (
                  <button key={i} type="button" className={styles.initialArrow} aria-label={`Letter ${i + 1}: next`} onClick={() => stepLetter(i, 1)}>
                    ▲
                  </button>
                ))}
              </div>
              <div className={styles.initials} data-testid="initials" role="group" aria-label="Initials, three letters">
                {letters.map((v, i) => (
                  <span key={i} className={styles.letter} data-active={i === cursor ? 'true' : 'false'}>
                    {String.fromCharCode(v + A)}
                  </span>
                ))}
              </div>
              <div className={styles.initialArrows}>
                {letters.map((_, i) => (
                  <button key={i} type="button" className={styles.initialArrow} aria-label={`Letter ${i + 1}: previous`} onClick={() => stepLetter(i, 25)}>
                    ▼
                  </button>
                ))}
              </div>
              <div className={styles.saveActions}>
                <RetroButton onClick={save}>SAVE</RetroButton>
                <button className={styles.link} onClick={() => setEntering(false)}>SKIP</button>
              </div>
            </div>
            <p className={`${styles.legend} ${styles.keysOnly}`}>↑ ↓ letter · ← → move · ENTER save</p>
          </Panel>
        ) : null}
        {!entering && scores.length > 0 ? (
          <Panel title="TOP 10" className={`${styles.compact} ${styles.top10}`}>
            <HighScoreTable scores={scores} highlight={rank} />
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
