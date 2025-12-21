import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Note, LevelData, GameSettings, BASE_APPROACH_RATE, HIT_WINDOW_PERFECT, HIT_WINDOW_GOOD, LEAD_IN_TIME, Judgment, GameResult } from '../types';
import { audioService } from '../services/audioService';
import { Button } from './Button';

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
  const scoreRef = useRef({ perfect: 0, good: 0, miss: 0, combo: 0, score: 0 });
  const isRunningRef = useRef(false);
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
    scoreRef.current = { perfect: 0, good: 0, miss: 0, combo: 0, score: 0 };
    setHudState({ score: 0, combo: 0, judgment: Judgment.NONE, timingDiff: 0 });

    // Audio Setup
    await audioService.init();
    audioService.stop(); 
    
    // Schedule
    const now = audioService.getCurrentTime();
    const effectiveStartTime = now + LEAD_IN_TIME;
    
    // Updated: Pass BPM and Duration for correct background rhythm
    audioService.scheduleMusic(level.bpm, level.duration, effectiveStartTime);
    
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

  // Input Handling: Key Down
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      togglePause();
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
        scoreRef.current.score += 300 + (scoreRef.current.combo * 10);
        scoreRef.current.combo++;
      } else if (absDiff <= HIT_WINDOW_GOOD) {
        judgment = Judgment.GOOD;
        scoreRef.current.good++;
        scoreRef.current.score += 100 + (scoreRef.current.combo * 5);
        scoreRef.current.combo++;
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
        holdingNote.isHolding = false;
        const currentTime = audioService.getCurrentTime() - startTimeRef.current;
        const endTime = holdingNote.time + (holdingNote.duration || 0);
        
        if (endTime - currentTime > HIT_WINDOW_GOOD) {
           holdingNote.missed = true;
           scoreRef.current.miss++;
           scoreRef.current.combo = 0;
           setHudState(prev => ({ ...prev, combo: 0, judgment: Judgment.MISS }));
        } else {
           holdingNote.finished = true;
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
        if (!keyPressesRef.current[note.column]) {
           note.isHolding = false;
           if (endTime - currentTime > HIT_WINDOW_GOOD) {
             note.missed = true;
             scoreRef.current.miss++;
             scoreRef.current.combo = 0;
             setHudState(prev => ({ ...prev, combo: 0, judgment: Judgment.MISS }));
           }
        }
        if (currentTime >= endTime) {
          note.finished = true;
          note.isHolding = false;
          scoreRef.current.score += 200; 
          scoreRef.current.perfect++;
          scoreRef.current.combo++;
          setHudState(prev => ({ ...prev, score: scoreRef.current.score, combo: scoreRef.current.combo }));
        }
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
        maxCombo: scoreRef.current.combo,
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
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#0a0a12] border border-[#00f3ff] p-8 max-w-sm w-full relative clip-path-polygon shadow-[0_0_50px_rgba(0,243,255,0.2)]">
            <h2 className="text-3xl font-black text-center text-white mb-8 tracking-widest italic uppercase drop-shadow-[0_0_10px_#00f3ff]">System Paused</h2>
            <div className="flex flex-col gap-4">
              <Button onClick={togglePause}>Resume Mission</Button>
              <Button variant="secondary" onClick={startGame}>Restart Sector</Button>
              <Button variant="danger" onClick={onExit}>Abort Mission</Button>
            </div>
          </div>
        </div>
      )}

      {/* HUD Overlay */}
      <div className={`absolute top-0 left-0 w-full h-full pointer-events-none z-20 flex flex-col justify-between p-8 max-w-4xl mx-auto left-0 right-0 transition-opacity duration-200 ${isPaused ? 'opacity-20 blur-sm' : 'opacity-100'}`}>
        
        {/* Top Bar */}
        <div className="flex justify-between items-start">
          <div className="flex flex-col">
            <h1 className="text-4xl font-bold font-mono text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]">
              {scoreRef.current.score.toString().padStart(7, '0')}
            </h1>
            <span className="text-sm text-cyan-400 tracking-widest uppercase">Score</span>
          </div>
          <div className="text-right">
            <h2 className="text-2xl font-bold text-white tracking-wider">{level.title}</h2>
            <span className="text-xs text-gray-400 uppercase tracking-[0.2em]">{level.difficulty}</span>
          </div>
        </div>

        {/* Center Judgment Area */}
        <div className="absolute top-1/3 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center">
          {settings.showCombo && hudState.combo > 1 && (
             <div className="text-6xl font-bold font-mono text-white animate-pulse drop-shadow-[0_0_15px_#00f3ff]">
               {hudState.combo}
               <div className="text-sm text-cyan-300 tracking-widest font-normal mt-[-10px]">COMBO</div>
             </div>
          )}
          
          {settings.showJudgment && hudState.judgment !== Judgment.NONE && (
            <div className="mt-8 flex flex-col items-center">
                <div className={`text-4xl font-black tracking-widest uppercase transition-all duration-100 transform scale-110 
                ${hudState.judgment === Judgment.PERFECT ? 'text-[#ff00ff] drop-shadow-[0_0_20px_#ff00ff]' : 
                    hudState.judgment === Judgment.GOOD ? 'text-[#00f3ff] drop-shadow-[0_0_20px_#00f3ff]' : 
                    'text-red-500 drop-shadow-[0_0_10px_red]'}`}>
                {hudState.judgment}
                </div>
                {/* Fast/Slow Indicator */}
                {settings.showFastSlow && hudState.judgment !== Judgment.PERFECT && hudState.judgment !== Judgment.MISS && (
                    <div className={`text-xs font-mono mt-1 ${hudState.timingDiff < 0 ? 'text-blue-400' : 'text-orange-400'}`}>
                        {hudState.timingDiff < 0 ? 'EARLY' : 'LATE'}
                    </div>
                )}
            </div>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="flex justify-between items-end pointer-events-auto">
          <button onClick={togglePause} className="text-xs text-gray-500 hover:text-white border border-gray-800 hover:border-white px-4 py-2 transition-colors uppercase tracking-widest">
            Pause (ESC)
          </button>
          
          <div className="flex gap-4">
            {settings.keyBindings.map((k, i) => (
              <div key={i} className="w-12 h-12 border border-gray-700 flex items-center justify-center text-gray-500 font-mono text-xl uppercase">
                {k}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
