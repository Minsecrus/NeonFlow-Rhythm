import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Note, LevelData, GameSettings, BASE_APPROACH_RATE, HIT_WINDOW_PERFECT, HIT_WINDOW_GOOD, LEAD_IN_TIME, Judgment, GameResult, KeyMode, Lane, bindingsFor } from '../types';
import { audioService } from '../services/audioService';
import { HUD } from './HUD';
import { PauseMenu } from './PauseMenu';
import { laneAt, layOutPlayfield } from './playfield';
import { useTouchScreen } from './useTouchScreen';

const MAX_PIXEL_RATIO = 2; // Phones go up to 4, which costs frames and shows no difference

const MAX_CIRCLE_RADIUS = 40; // Or circles in wide lanes would run into each other

const CYAN = '#00f3ff';
const MAGENTA = '#ff00ff';
/** Mirrored between the hands. */
const LANE_COLORS: Record<KeyMode, string[]> = {
  4: [CYAN, MAGENTA, MAGENTA, CYAN],
  6: [CYAN, MAGENTA, CYAN, CYAN, MAGENTA, CYAN],
};

interface GameCanvasProps {
  level: LevelData;
  settings: GameSettings;
  onGameOver: (result: GameResult) => void;
  onExit: () => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ level, settings, onGameOver, onExit }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchLayerRef = useRef<HTMLDivElement>(null);
  const isTouch = useTouchScreen();
  const { keys } = level;
  const keyBindings = bindingsFor(settings, keys);
  
  // Game State Refs
  const startTimeRef = useRef<number>(0);
  const notesRef = useRef<Note[]>([]); 
  const scoreRef = useRef({ perfect: 0, good: 0, miss: 0, combo: 0, maxCombo: 0, score: 0 });
  const isRunningRef = useRef(false);
  const runIdRef = useRef(0);
  const requestRef = useRef<number>(0);
  
  // React State
  const [hudState, setHudState] = useState({ 
    score: 0, 
    combo: 0, 
    judgment: Judgment.NONE,
    timingDiff: 0 // For Fast/Slow indicator
  });
  const [isPaused, setIsPaused] = useState(false);
  const [isReady, setIsReady] = useState(false);

  // What holds each lane down: a key, or a finger by its pointer id
  const heldLanesRef = useRef(new Map<string | number, number>());

  const playfieldRef = useRef(layOutPlayfield(0, 0, isTouch, keys));

  // Apply Volume Settings on mount/update
  useEffect(() => {
    audioService.setMasterVolume(settings.masterVolume);
    audioService.setMusicVolume(settings.musicVolume);
    audioService.setSfxVolume(settings.sfxVolume);
  }, [settings]);

  // Start / Restart Game Logic
  const startGame = useCallback(async () => {
    const runId = ++runIdRef.current;
    setIsReady(false);
    setIsPaused(false);
    
    // Reset Data
    // Process notes for Mirror Mode if enabled
    const processedNotes = JSON.parse(JSON.stringify(level.notes)).map((n: Note) => {
        if (settings.mirror) {
            n.column = (keys - 1 - n.column) as Lane;
        }
        return n;
    });

    notesRef.current = processedNotes;
    scoreRef.current = { perfect: 0, good: 0, miss: 0, combo: 0, maxCombo: 0, score: 0 };
    heldLanesRef.current.clear();
    setHudState({ score: 0, combo: 0, judgment: Judgment.NONE, timingDiff: 0 });

    // Audio Setup
    audioService.stop(); // Before init, which would let a paused song sound again
    await audioService.init();
    // Restarted or left while the audio context was resuming: this run must not make sound
    if (runId !== runIdRef.current) return;
    
    // Schedule
    const now = audioService.getCurrentTime();
    const effectiveStartTime = now + LEAD_IN_TIME;
    
    if (level.audio) {
      audioService.playSong(level.audio, effectiveStartTime);
    } else {
      // Updated: Pass BPM and Duration for correct background rhythm
      audioService.scheduleMusic(level.bpm, level.duration, effectiveStartTime, level.firstBeat);
    }
    
    // Visual start time is shifted by offset
    startTimeRef.current = effectiveStartTime + (settings.audioOffset / 1000);
    
    isRunningRef.current = true;
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    requestRef.current = requestAnimationFrame(gameLoop);
    setIsReady(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, settings.mirror, settings.audioOffset]);

  useEffect(() => {
    startGame();
    return () => {
      runIdRef.current++;
      isRunningRef.current = false;
      cancelAnimationFrame(requestRef.current);
      audioService.stop();
    };
  }, [startGame]);

  // Pause Logic
  const togglePause = useCallback(() => {
    if (!isReady) return;

    if (isRunningRef.current) {
      isRunningRef.current = false;
      cancelAnimationFrame(requestRef.current);
      audioService.suspend();
      setIsPaused(true);
    } else {
      isRunningRef.current = true;
      audioService.resume();
      requestRef.current = requestAnimationFrame(gameLoop);
      setIsPaused(false);
    }
  }, [isReady]);

  // The song keeps playing in a hidden tab while the game loop does not, so pause instead
  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden && isRunningRef.current) togglePause();
    };
    pauseWhenHidden(); // The tab may have been hidden before the game was ready
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, [togglePause]);

  const addHit = (points: number) => {
    const stats = scoreRef.current;
    stats.score += points;
    stats.combo++;
    stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
  };

  const completeHold = (note: Note) => {
    note.finished = true;
    note.isHolding = false;
    scoreRef.current.perfect++;
    addHit(200);
    setHudState(prev => ({ ...prev, score: scoreRef.current.score, combo: scoreRef.current.combo }));
  };

  const breakHold = (note: Note) => {
    note.missed = true;
    note.isHolding = false;
    scoreRef.current.miss++;
    scoreRef.current.combo = 0;
    setHudState(prev => ({ ...prev, combo: 0, judgment: Judgment.MISS }));
  };

  const pressLane = useCallback((source: string | number, lane: number) => {
    if (!isRunningRef.current || isPaused) return;

    if (heldLanesRef.current.has(source)) return;
    heldLanesRef.current.set(source, lane);

    const currentTime = audioService.getCurrentTime() - startTimeRef.current;
    
    const notesInCol = notesRef.current.filter(n => 
      n.column === lane && 
      !n.hit && 
      !n.missed &&
      !n.finished
    );
    
    const targetNote = notesInCol.find(n => Math.abs(currentTime - n.time) < HIT_WINDOW_GOOD);

    if (targetNote) {
      const rawDiff = currentTime - targetNote.time;
      const absDiff = Math.abs(rawDiff);
      
      let judgment = Judgment.MISS;

      if (absDiff <= HIT_WINDOW_PERFECT) {
        judgment = Judgment.PERFECT;
        scoreRef.current.perfect++;
        addHit(300 + (scoreRef.current.combo * 10));
      } else if (absDiff <= HIT_WINDOW_GOOD) {
        judgment = Judgment.GOOD;
        scoreRef.current.good++;
        addHit(100 + (scoreRef.current.combo * 5));
      }

      if (judgment !== Judgment.MISS) {
        targetNote.hit = true;
        
        if (targetNote.duration && targetNote.duration > 0) {
          targetNote.isHolding = true;
        } else {
          targetNote.finished = true;
        }

        // Use selected SFX
        audioService.playNoteSound(lane, settings.sfxType);
        
        setHudState({
          score: scoreRef.current.score,
          combo: scoreRef.current.combo,
          judgment: judgment,
          timingDiff: rawDiff // Pass for Fast/Slow indicator
        });
      }
    }
  }, [isPaused, settings.sfxType]);

  const releaseLane = useCallback((source: string | number) => {
    const held = heldLanesRef.current;
    const lane = held.get(source);
    if (lane === undefined) return;
    held.delete(source);
    if ([...held.values()].includes(lane)) return; // Another finger is still on this lane

    const holdingNote = notesRef.current.find(n => n.column === lane && n.isHolding && !n.finished);
    if (holdingNote) {
      const currentTime = audioService.getCurrentTime() - startTimeRef.current;
      const endTime = holdingNote.time + (holdingNote.duration || 0);
      
      if (endTime - currentTime > HIT_WINDOW_GOOD) {
         breakHold(holdingNote);
      } else {
         completeHold(holdingNote);
      }
    }
  }, []);

  // Input Handling: Keyboard
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (!e.repeat) togglePause();
      return;
    }

    // Use Custom Keybindings
    const key = e.key.toLowerCase();
    const lane = keyBindings.indexOf(key);
    if (lane !== -1) pressLane(key, lane);
  }, [togglePause, pressLane, keyBindings]);

  const handleKeyUp = useCallback((e: KeyboardEvent) => releaseLane(e.key.toLowerCase()), [releaseLane]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  // Input Handling: Touch. A finger keeps the lane it landed on until it lifts, even if it slides.
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || !canvasRef.current) return;
    const x = e.clientX - canvasRef.current.getBoundingClientRect().left;
    pressLane(e.pointerId, laneAt(playfieldRef.current, x));
  };

  useEffect(() => {
    const handlePointerEnd = (e: PointerEvent) => releaseLane(e.pointerId);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [releaseLane]);

  // Keeps the magnifier and the long-press menu away while a finger holds a note.
  // React registers touchstart as passive, where preventDefault does nothing.
  useEffect(() => {
    const layer = touchLayerRef.current;
    const preventDefault = (e: TouchEvent) => e.preventDefault();
    layer?.addEventListener('touchstart', preventDefault, { passive: false });
    return () => layer?.removeEventListener('touchstart', preventDefault);
  }, []);

  // Main Game Loop
  const gameLoop = () => {
    if (!isRunningRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const glow = (blur: number) => (settings.vfxIntensity === 'off' ? 0 : blur * pixelRatio); // The transform leaves shadows alone

    const currentTime = audioService.getCurrentTime() - startTimeRef.current;
    playfieldRef.current = layOutPlayfield(width, height, isTouch, keys);
    const { trackX, trackWidth, columnWidth, noteWidth, hitLineY, speedScale } = playfieldRef.current;
    const approachRate = BASE_APPROACH_RATE * settings.noteSpeed * speedScale; // Apply User Speed

    // Hold Logic Update
    notesRef.current.forEach(note => {
      if (note.isHolding && !note.finished) {
        const endTime = note.time + (note.duration || 0);
        // Releases are judged in releaseLane; only the natural end of a hold is left to detect here
        if (currentTime >= endTime) completeHold(note);
      }
    });

    // --- Drawing ---
    
    // Clear
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, width, height);

    // Track Background
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#0a0a12');
    gradient.addColorStop(1, '#141428');
    ctx.fillStyle = gradient;
    ctx.fillRect(trackX, 0, trackWidth, height);

    // Background Dim Overlay
    if (settings.backgroundDim > 0) {
        ctx.fillStyle = `rgba(0,0,0,${settings.backgroundDim})`;
        ctx.fillRect(trackX, 0, trackWidth, height);
    }

    // Grid Lines
    ctx.lineWidth = 2;
    for (let i = 0; i <= keys; i++) {
      // The middle lanes of six share a color, so a brighter line parts the hands
      ctx.strokeStyle = keys === 6 && i === 3 ? '#5a5a9a' : '#1a1a3a';
      const x = trackX + i * columnWidth;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Hit Line
    ctx.shadowBlur = glow(10);
    ctx.shadowColor = '#00f3ff';
    ctx.strokeStyle = '#00f3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(trackX, hitLineY);
    ctx.lineTo(trackX + trackWidth, hitLineY);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Song Progress
    const progress = Math.min(1, Math.max(0, currentTime / level.duration));
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(trackX, 0, trackWidth * progress, 3);

    // Key Press Feedback
    const heldLanes = new Set(heldLanesRef.current.values());
    for (let lane = 0; lane < keys; lane++) {
      const x = trackX + lane * columnWidth;
      const pressed = heldLanes.has(lane);
      if (isTouch) {
        // Pads that show where to put the thumbs
        ctx.globalAlpha = pressed ? 0.35 : 0.08;
        ctx.fillStyle = LANE_COLORS[keys][lane];
        ctx.fillRect(x + 3, hitLineY + 6, columnWidth - 6, height - hitLineY - 12);
        ctx.globalAlpha = 1;
      }
      if (pressed) {
        const grad = ctx.createLinearGradient(0, hitLineY - 50, 0, hitLineY + 20);
        grad.addColorStop(0, 'rgba(0, 243, 255, 0)');
        grad.addColorStop(1, 'rgba(0, 243, 255, 0.4)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, hitLineY - 50, columnWidth, 70);
      }
    }

    // Notes Rendering
    notesRef.current.forEach(note => {
      if (note.finished || note.missed) return;

      const timeToHit = note.time - currentTime;
      const duration = note.duration || 0;
      
      let headY = hitLineY - (timeToHit * approachRate);
      if (note.isHolding) headY = hitLineY;

      let tailY = headY;
      if (duration > 0) {
        if (note.isHolding) {
           const remaining = (note.time + duration) - currentTime;
           tailY = hitLineY - (remaining * approachRate);
        } else {
           tailY = headY - (duration * approachRate);
        }
      }

      if (!note.hit && !note.isHolding && timeToHit < -HIT_WINDOW_GOOD && !note.missed) {
        note.missed = true;
        scoreRef.current.miss++;
        scoreRef.current.combo = 0;
        setHudState(prev => ({ ...prev, combo: 0, judgment: Judgment.MISS }));
      }

      const maxY = Math.max(headY, tailY);
      const minY = Math.min(headY, tailY);
      
      if (maxY > -100 && minY < height + 100) {
        const x = trackX + note.column * columnWidth + (columnWidth - noteWidth) / 2;
        const color = LANE_COLORS[keys][note.column];
        
        // Render based on Skin
        const drawNoteHead = (px: number, py: number) => {
            if (settings.noteSkin === 'circle') {
                const radius = Math.min(noteWidth/2 - 2, MAX_CIRCLE_RADIUS);
                ctx.beginPath();
                ctx.arc(px + noteWidth/2, py, radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(px + noteWidth/2, py, radius - 6, 0, Math.PI * 2);
                ctx.fillStyle = '#fff';
                ctx.fill();
                ctx.fillStyle = color; // reset
            } else if (settings.noteSkin === 'arrow') {
                 // Simplified Triangle
                 ctx.beginPath();
                 ctx.moveTo(px, py - 10);
                 ctx.lineTo(px + noteWidth, py - 10);
                 ctx.lineTo(px + noteWidth/2, py + 10);
                 ctx.fill();
            } else {
                // Bar (Default)
                const noteHeight = 20;
                ctx.fillRect(px, py - noteHeight/2, noteWidth, noteHeight);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(px + 5, py - 2, noteWidth - 10, 4);
                ctx.fillStyle = color;
            }
        };

        if (duration > 0) {
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = color;
          ctx.fillRect(x + 10, tailY, noteWidth - 20, headY - tailY);
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + noteWidth/2 - 2, tailY, 4, headY - tailY);
          ctx.globalAlpha = 1.0;
          ctx.fillStyle = color;
          ctx.fillRect(x + 10, tailY - 5, noteWidth - 20, 10);
        }

        if (!note.isHolding) {
          ctx.shadowBlur = glow(15);
          ctx.shadowColor = color;
          ctx.fillStyle = color;
          drawNoteHead(x, headY);
          ctx.shadowBlur = 0;
        } else {
          ctx.shadowBlur = glow(20);
          ctx.shadowColor = '#ffffff';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, hitLineY - 10, noteWidth, 20);
          ctx.shadowBlur = 0;
        }
      }
    });

    if (currentTime > level.duration + 1) {
      onGameOver({
        ...scoreRef.current,
        total: level.notes.length + level.notes.filter(note => note.duration).length
      });
      isRunningRef.current = false;
      return;
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  };

  return (
    <div className="fixed inset-0 bg-[#050508] select-none">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#1a1a2e] via-[#050508] to-black opacity-80 pointer-events-none"></div>
      
      <div
        ref={touchLayerRef}
        onPointerDown={handlePointerDown}
        className="absolute inset-0 z-10 flex justify-center touch-none"
      >
        <canvas 
          ref={canvasRef} 
          className="w-full h-full max-w-2xl"
        />
      </div>

      {isPaused && (
        <PauseMenu 
          onResume={togglePause} 
          onRestart={startGame} 
          onExit={onExit} 
        />
      )}

      <HUD 
        score={hudState.score}
        combo={hudState.combo}
        judgment={hudState.judgment}
        timingDiff={hudState.timingDiff}
        level={level}
        settings={settings}
        isPaused={isPaused}
        isTouch={isTouch}
        onPause={togglePause}
      />
    </div>
  );
};
