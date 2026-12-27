import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Note, LevelData, GameSettings, BASE_APPROACH_RATE, HIT_WINDOW_PERFECT, HIT_WINDOW_GOOD, LEAD_IN_TIME, Judgment, GameResult } from '../types';
import { audioService } from '../services/audioService';
import { HUD } from './HUD';
import { PauseMenu } from './PauseMenu';

interface GameCanvasProps {
  level: LevelData;
  settings: GameSettings;
  onGameOver: (result: GameResult) => void;
  onExit: () => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ level, settings, onGameOver, onExit }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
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

  // Key press visuals
  const keyPressesRef = useRef<boolean[]>([false, false, false, false]);

  // Derived Constants
  const TRACK_WIDTH = 320;
  const NOTE_WIDTH = 70;
  const HIT_LINE_Y_OFFSET = 100;
  const APPROACH_RATE = BASE_APPROACH_RATE * settings.noteSpeed; // Apply User Speed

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
            n.column = (3 - n.column) as 0|1|2|3;
        }
        return n;
    });

    notesRef.current = processedNotes;
    scoreRef.current = { perfect: 0, good: 0, miss: 0, combo: 0, maxCombo: 0, score: 0 };
    keyPressesRef.current = [false, false, false, false];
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

  // Input Handling: Key Down
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (!e.repeat) togglePause();
      return;
    }

    if (!isRunningRef.current || isPaused) return;

    // Use Custom Keybindings
    const keyIndex = settings.keyBindings.indexOf(e.key.toLowerCase());
    if (keyIndex === -1) return;

    if (keyPressesRef.current[keyIndex]) return; 
    keyPressesRef.current[keyIndex] = true;

    const currentTime = audioService.getCurrentTime() - startTimeRef.current;
    
    const notesInCol = notesRef.current.filter(n => 
      n.column === keyIndex && 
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
        audioService.playNoteSound(keyIndex, settings.sfxType);
        
        setHudState({
          score: scoreRef.current.score,
          combo: scoreRef.current.combo,
          judgment: judgment,
          timingDiff: rawDiff // Pass for Fast/Slow indicator
        });
      }
    }
  }, [isPaused, togglePause, settings.keyBindings, settings.sfxType]);

  // Input Handling: Key Up
  const handleKeyUp = useCallback((e: KeyboardEvent) => {
    const keyIndex = settings.keyBindings.indexOf(e.key.toLowerCase());
    if (keyIndex !== -1) {
      keyPressesRef.current[keyIndex] = false;

      const holdingNote = notesRef.current.find(n => n.column === keyIndex && n.isHolding && !n.finished);
      if (holdingNote) {
        const currentTime = audioService.getCurrentTime() - startTimeRef.current;
        const endTime = holdingNote.time + (holdingNote.duration || 0);
        
        if (endTime - currentTime > HIT_WINDOW_GOOD) {
           breakHold(holdingNote);
        } else {
           completeHold(holdingNote);
        }
      }
    }
  }, [settings.keyBindings]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);


  // Main Game Loop
  const gameLoop = () => {
    if (!isRunningRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    }

    const currentTime = audioService.getCurrentTime() - startTimeRef.current;
    const width = canvas.width;
    const height = canvas.height;
    const trackX = (width - TRACK_WIDTH) / 2;
    const hitLineY = height - HIT_LINE_Y_OFFSET;

    // Hold Logic Update
    notesRef.current.forEach(note => {
      if (note.isHolding && !note.finished) {
        const endTime = note.time + (note.duration || 0);
        // Releases are judged in handleKeyUp; only the natural end of a hold is left to detect here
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
    ctx.fillRect(trackX, 0, TRACK_WIDTH, height);

    // Background Dim Overlay
    if (settings.backgroundDim > 0) {
        ctx.fillStyle = `rgba(0,0,0,${settings.backgroundDim})`;
        ctx.fillRect(trackX, 0, TRACK_WIDTH, height);
    }

    // Grid Lines
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1a1a3a';
    for (let i = 0; i <= 4; i++) {
      const x = trackX + i * (TRACK_WIDTH / 4);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Hit Line
    ctx.shadowBlur = settings.vfxIntensity !== 'off' ? 10 : 0;
    ctx.shadowColor = '#00f3ff';
    ctx.strokeStyle = '#00f3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(trackX, hitLineY);
    ctx.lineTo(trackX + TRACK_WIDTH, hitLineY);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Song Progress
    const progress = Math.min(1, Math.max(0, currentTime / level.duration));
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(trackX, 0, TRACK_WIDTH * progress, 3);

    // Key Press Feedback
    keyPressesRef.current.forEach((pressed, index) => {
      if (pressed) {
        const colWidth = TRACK_WIDTH / 4;
        const x = trackX + index * colWidth;
        const grad = ctx.createLinearGradient(0, hitLineY - 50, 0, hitLineY + 20);
        grad.addColorStop(0, 'rgba(0, 243, 255, 0)');
        grad.addColorStop(1, 'rgba(0, 243, 255, 0.4)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, hitLineY - 50, colWidth, 70);
      }
    });

    // Notes Rendering
    notesRef.current.forEach(note => {
      if (note.finished || note.missed) return;

      const timeToHit = note.time - currentTime;
      const duration = note.duration || 0;
      
      let headY = hitLineY - (timeToHit * APPROACH_RATE);
      if (note.isHolding) headY = hitLineY;

      let tailY = headY;
      if (duration > 0) {
        if (note.isHolding) {
           const remaining = (note.time + duration) - currentTime;
           tailY = hitLineY - (remaining * APPROACH_RATE);
        } else {
           tailY = headY - (duration * APPROACH_RATE);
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
        const colWidth = TRACK_WIDTH / 4;
        const x = trackX + note.column * colWidth + (colWidth - NOTE_WIDTH) / 2;
        const color = note.column === 0 || note.column === 3 ? '#00f3ff' : '#ff00ff';
        
        // Render based on Skin
        const drawNoteHead = (px: number, py: number) => {
            if (settings.noteSkin === 'circle') {
                ctx.beginPath();
                ctx.arc(px + NOTE_WIDTH/2, py, NOTE_WIDTH/2 - 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(px + NOTE_WIDTH/2, py, NOTE_WIDTH/2 - 8, 0, Math.PI * 2);
                ctx.fillStyle = '#fff';
                ctx.fill();
                ctx.fillStyle = color; // reset
            } else if (settings.noteSkin === 'arrow') {
                 // Simplified Triangle
                 ctx.beginPath();
                 ctx.moveTo(px, py - 10);
                 ctx.lineTo(px + NOTE_WIDTH, py - 10);
                 ctx.lineTo(px + NOTE_WIDTH/2, py + 10);
                 ctx.fill();
            } else {
                // Bar (Default)
                const noteHeight = 20;
                ctx.fillRect(px, py - noteHeight/2, NOTE_WIDTH, noteHeight);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(px + 5, py - 2, NOTE_WIDTH - 10, 4);
                ctx.fillStyle = color;
            }
        };

        if (duration > 0) {
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = color;
          ctx.fillRect(x + 10, tailY, NOTE_WIDTH - 20, headY - tailY);
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + NOTE_WIDTH/2 - 2, tailY, 4, headY - tailY);
          ctx.globalAlpha = 1.0;
          ctx.fillStyle = color;
          ctx.fillRect(x + 10, tailY - 5, NOTE_WIDTH - 20, 10);
        }

        if (!note.isHolding) {
          ctx.shadowBlur = settings.vfxIntensity === 'off' ? 0 : 15;
          ctx.shadowColor = color;
          ctx.fillStyle = color;
          drawNoteHead(x, headY);
          ctx.shadowBlur = 0;
        } else {
          ctx.shadowBlur = settings.vfxIntensity === 'off' ? 0 : 20;
          ctx.shadowColor = '#ffffff';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, hitLineY - 10, NOTE_WIDTH, 20);
          ctx.shadowBlur = 0;
        }
      }
    });

    if (currentTime > level.duration + 1) {
      onGameOver({
        ...scoreRef.current,
        levelTitle: level.title
      });
      isRunningRef.current = false;
      return;
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  };

  return (
    <div className="relative w-full h-screen flex justify-center items-center bg-[#050508]">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#1a1a2e] via-[#050508] to-black opacity-80 pointer-events-none"></div>
      
      <canvas 
        ref={canvasRef} 
        className="w-full h-full max-w-2xl relative z-10"
      />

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
        onPause={togglePause}
      />
    </div>
  );
};
