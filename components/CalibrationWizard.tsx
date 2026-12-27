import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from './Button';
import { useTouchScreen } from './useTouchScreen';
import { audioService } from '../services/audioService';

interface CalibrationWizardProps {
  offset: number;
  keyBindings: string[];
  onDone: (offset: number) => void;
  onCancel: () => void;
}

export const MAX_OFFSET = 400; // ms, room for slow Bluetooth headphones plus the keyboard

// Three beats and a rest, in a loop. All times are in ms.
const BEAT = 500;
const BEATS_PER_LOOP = 4;
const LOOP = BEAT * BEATS_PER_LOOP;
const EARLIEST_PRESS = 150; // Before its beat. The rest of the beat belongs to late presses, which are far more common
const REVEAL_AT = LOOP - EARLIEST_PRESS; // Into the loop, just before the next loop's presses can start
const START_DELAY = 500;
const SCHEDULE_AHEAD = 1000;
const SCHEDULE_MARGIN = 100; // A beat scheduled too late would sound at once, off the grid

const WARMUP_PRESSES = 3;
const FEWEST_PRESSES = 6;
const RECENT_PRESSES = 12;
const MAX_SPREAD = 30;
const MATCH_WITHIN = 10;
const SUGGESTION_STEP = 5;

const WIDTH = 320;
const HEIGHT = 400;
const LINE_Y = 240;
const PX_PER_MS = 0.4;

interface Press {
  beat: number;
  delay: number; // From the scheduled beat to the press, whatever the offset is
  isWarmup: boolean;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const clampOffset = (offset: number) => Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, offset));
const signed = (value: number) => `${value > 0 ? '+' : ''}${value} ms`;
const recentDelays = (presses: Press[]) => presses.filter(press => !press.isWarmup).slice(-RECENT_PRESSES).map(press => press.delay);

/**
 * Finds the audio offset the way Phigros does: tap along to three beats, then see where the
 * taps landed against the line. The falling note hides while you tap, because following it
 * with your eyes would measure your eyes and not the delay of the sound.
 */
export const CalibrationWizard: React.FC<CalibrationWizardProps> = ({ offset: initialOffset, keyBindings, onDone, onCancel }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isTouch = useTouchScreen();
  const firstBeatRef = useRef(Infinity); // Audio clock, seconds
  const pressesRef = useRef<Press[]>([]);
  const revealedLoopRef = useRef(-1);

  const [offset, setOffset] = useState(initialOffset);
  const [suggestion, setSuggestion] = useState<number | null>(null);
  const [pressesInLoop, setPressesInLoop] = useState(0);
  const [status, setStatus] = useState('Listen, then tap once on each of the three beats.');

  const offsetRef = useRef(offset);
  offsetRef.current = offset;

  const elapsed = () => (audioService.getCurrentTime() - firstBeatRef.current) * 1000;

  const judge = () => {
    setSuggestion(null);
    const delays = recentDelays(pressesRef.current);
    if (delays.length < FEWEST_PRESSES) {
      setStatus('Good. Keep tapping by ear. Do not aim for the line.');
      return;
    }
    const delay = median(delays);
    const spread = median(delays.map(value => Math.abs(value - delay)));
    const error = Math.round(delay - offsetRef.current);
    if (spread > MAX_SPREAD) {
      setStatus('Your taps are uneven. Keep tapping with the beat.');
    } else if (Math.abs(delay) > MAX_OFFSET) {
      setStatus('The sound is too late to correct. Try wired headphones.');
    } else if (Math.abs(error) <= MATCH_WITHIN) {
      setStatus('Your taps match the offset.');
    } else {
      const suggested = clampOffset(Math.round(delay / SUGGESTION_STEP) * SUGGESTION_STEP);
      setSuggestion(suggested);
      setStatus(`Your taps are ${Math.abs(error)} ms ${error > 0 ? 'late' : 'early'}. Suggested offset ${signed(suggested)}.`);
    }
  };

  const press = () => {
    const time = elapsed();
    const beat = Math.floor((time + EARLIEST_PRESS) / BEAT);
    if (!(beat >= 0)) return;

    const last = pressesRef.current.at(-1);
    if (last?.beat === beat) return;
    if (last && time - (last.beat * BEAT + last.delay) >= LOOP) pressesRef.current = []; // They stopped and started over

    const presses = pressesRef.current;
    const isWarmup = presses.length < WARMUP_PRESSES;
    if (beat % BEATS_PER_LOOP === BEATS_PER_LOOP - 1) {
      // A tap in the rest but none on the first beat: the sound is so late that every tap
      // of this loop was taken for an early one on the following beat
      const inLoop = presses.filter(p => p.beat > beat - BEATS_PER_LOOP);
      if (inLoop.length === 0 || inLoop[0].beat % BEATS_PER_LOOP === 0) return;
      inLoop.forEach(p => {
        p.beat--;
        p.delay += BEAT;
      });
      presses.push({ beat: beat - 1, delay: time - (beat - 1) * BEAT, isWarmup });
      return;
    }

    presses.push({ beat, delay: time - beat * BEAT, isWarmup });
    const loop = Math.floor(beat / BEATS_PER_LOOP);
    setPressesInLoop(presses.filter(p => Math.floor(p.beat / BEATS_PER_LOOP) === loop).length);
  };

  const adjust = (change: number) => {
    const next = clampOffset(offset + change);
    setOffset(next);
    setSuggestion(null);
    setStatus(`Offset ${signed(next)}. The note should reach the line exactly when you hear the beat.`);
  };

  const confirm = () => {
    if (suggestion === null) {
      onDone(offset);
      return;
    }
    setOffset(suggestion);
    setSuggestion(null);
    setStatus('Applied. Stop tapping and watch the note, or tap again to check.');
  };

  const draw = (time: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== WIDTH * ratio) {
      canvas.width = WIDTH * ratio;
      canvas.height = HEIGHT * ratio;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const heightOf = (lateness: number) => LINE_Y + lateness * PX_PER_MS;
    const presses = pressesRef.current;
    const last = presses.at(-1);
    const isTapping = last !== undefined && time - last.beat * BEAT < LOOP;
    const chartTime = time - offsetRef.current;

    ctx.fillStyle = '#ffd84d';
    ctx.fillRect(0, LINE_Y - 1.5, WIDTH, 3);

    if (!isTapping) {
      const nearest = Math.round(chartTime / BEAT);
      for (let beat = Math.max(0, nearest - 1); beat <= nearest + 1; beat++) {
        if (beat % BEATS_PER_LOOP === BEATS_PER_LOOP - 1) continue;
        const lateness = chartTime - beat * BEAT;
        ctx.globalAlpha = lateness > 0 ? Math.max(0, 1 - lateness / 250) : 1;
        ctx.fillStyle = '#00f3ff';
        ctx.fillRect(WIDTH / 2 - 60, heightOf(lateness) - 9, 120, 18);
      }
      ctx.globalAlpha = 1;
    }

    const shown = presses.filter(p => Math.floor(p.beat / BEATS_PER_LOOP) <= revealedLoopRef.current).slice(-RECENT_PRESSES);
    ctx.font = '12px "Share Tech Mono", monospace';
    shown.forEach((p, i) => {
      const error = Math.round(p.delay - offsetRef.current);
      const y = Math.max(8, Math.min(HEIGHT - 8, heightOf(error)));
      const isLatest = i >= shown.length - (BEATS_PER_LOOP - 1);
      ctx.globalAlpha = p.isWarmup ? 0.25 : isLatest ? 1 : 0.35;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(40, y - 1, WIDTH - 80, 2);
    });
    ctx.globalAlpha = 1;

    const delays = recentDelays(shown);
    if (delays.length > 0) {
      const error = Math.round(median(delays) - offsetRef.current);
      const y = Math.max(16, Math.min(HEIGHT - 8, heightOf(error)));
      ctx.fillStyle = '#ff00ff';
      ctx.fillRect(0, y - 2, 32, 4);
      ctx.fillText(error === 0 ? 'ON BEAT' : `${Math.abs(error)} ms ${error > 0 ? 'LATE' : 'EARLY'}`, 4, y - 8);
    }
  };

  // The loops below outlive single renders, so they call the newest version of these through a ref
  const latest = useRef({ judge, draw });
  latest.current = { judge, draw };

  useEffect(() => {
    let isActive = true;
    let frame = 0;
    let nextLoop = 0;

    const start = () => {
      firstBeatRef.current = audioService.getCurrentTime() + START_DELAY / 1000;
      pressesRef.current = [];
      revealedLoopRef.current = -1;
      nextLoop = 0;
      setPressesInLoop(0);
      setSuggestion(null);
    };

    const tick = () => {
      const time = elapsed();
      for (; nextLoop * LOOP < time + SCHEDULE_AHEAD; nextLoop++) {
        if (nextLoop * LOOP < time + SCHEDULE_MARGIN) continue;
        for (let beat = 0; beat < BEATS_PER_LOOP - 1; beat++) {
          const at = firstBeatRef.current + (nextLoop * LOOP + beat * BEAT) / 1000;
          audioService.playBeat(at, true);
          audioService.playBeat(at, false); // The click is easier to place than the kick alone
        }
      }

      const loop = Math.floor(time / LOOP);
      if (time - loop * LOOP >= REVEAL_AT && loop > revealedLoopRef.current) {
        revealedLoopRef.current = loop;
        setPressesInLoop(0);
        const last = pressesRef.current.at(-1);
        if (last && Math.floor(last.beat / BEATS_PER_LOOP) === loop) latest.current.judge();
      }
      latest.current.draw(time);
      frame = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      audioService.stop();
      if (document.hidden) return;
      start();
      setStatus('Paused while the tab was hidden. Tap along again.');
    };

    audioService.init().then(() => {
      if (!isActive) return;
      start();
      frame = requestAnimationFrame(tick);
      document.addEventListener('visibilitychange', handleVisibility);
    });

    return () => {
      isActive = false;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', handleVisibility);
      audioService.stop();
    };
  }, []);

  // A layout effect, because its cleanup runs while the dialog is still in the page and can give the focus back
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    headingRef.current?.focus();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      // Lane keys first: a player may have bound the arrows, and - and = still adjust then
      if (keyBindings.includes(key)) {
        event.preventDefault();
        if (!event.repeat) press();
      } else if (event.ctrlKey || event.metaKey || event.altKey) {
        return; // A browser shortcut
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        adjust((event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 1 : 5));
      } else if (event.key === '-' || event.key === '=') {
        adjust(event.key === '-' ? -5 : 5);
      } else if (event.key === 'Enter' && !event.repeat && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault(); // Or it would also press the button that gets the focus back
        confirm();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="calibration-title"
      onCancel={event => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-full max-w-2xl max-h-dvh overflow-y-auto border border-[#00f3ff]/40 bg-[#0a0a12] text-white p-4 sm:p-6 backdrop:bg-black/80"
    >
      <h2 id="calibration-title" ref={headingRef} tabIndex={-1} className="text-2xl font-bold tracking-wider mb-2 focus:outline-none">
        Offset Calibration
      </h2>
      <p className="text-sm text-gray-300 mb-4">
        Wear the headphones you play with. Tap{' '}
        {isTouch ? 'the box below' : keyBindings.map(key => (key === ' ' ? 'SPACE' : key.toUpperCase())).join(', ')} on
        each beat you hear. The note hides while you tap, and white lines show where your taps landed.
      </p>

      <div className="flex flex-wrap justify-center gap-6">
        <canvas
          ref={canvasRef}
          onPointerDown={press}
          role="img"
          aria-label="Falling note and tap marks. The result is given as text below."
          style={{ height: `min(${HEIGHT}px, 75vh)`, aspectRatio: WIDTH / HEIGHT }}
          className="max-w-full border border-gray-800 touch-none"
        />
        <div className="flex-1 min-w-[14rem] flex flex-col justify-center items-center font-mono">
          <div className="text-sm text-gray-400">Audio Offset</div>
          <div className="text-4xl text-[#00f3ff] my-3">{signed(offset)}</div>
          <div className="flex gap-2 mb-8">
            {[-5, -1, 1, 5].map(change => (
              <button
                key={change}
                onClick={() => adjust(change)}
                aria-label={`${change > 0 ? 'Add' : 'Subtract'} ${Math.abs(change)} ms`}
                className="w-11 h-11 border border-gray-700 text-gray-200 hover:border-[#00f3ff]"
              >
                {change > 0 ? `+${change}` : change}
              </button>
            ))}
          </div>
          <div className="flex gap-3" aria-hidden="true">
            {[1, 2, 3].map(count => (
              <div key={count} className={`w-4 h-4 rounded-full ${pressesInLoop >= count ? 'bg-white' : 'bg-gray-800'}`} />
            ))}
          </div>
        </div>
      </div>

      <p role="status" className="my-4 min-h-[3rem] text-cyan-200">{status}</p>
      <div className="flex flex-wrap gap-4">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
        <Button className="flex-1" onClick={confirm}>
          {suggestion === null ? `Use ${signed(offset)}` : `Apply ${signed(suggestion)}`}
        </Button>
      </div>
    </dialog>
  );
};
