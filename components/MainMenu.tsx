import React, { useEffect, useRef, useState } from 'react';
import { BestScore } from './BestScore';
import { Button } from './Button';
import { useFileDrop } from './useFileDrop';
import { useTouchScreen } from './useTouchScreen';
import { LevelData } from '../types';
import { PRESET_LEVELS } from '../services/presetLevels';
import { DEMO_SONGS, type DemoSong } from '../services/demoSongs';
import { bestOf, forgetSong } from '../services/records';
import { deleteSong, listSongs, type ImportedSong } from '../services/songStore';

interface MainMenuProps {
  onStartTutorial: () => void;
  onGenerate: (difficulty: string) => void;
  onOpenSettings: () => void;
  onPlayLevel: (level: LevelData) => void;
  onImportFile: (file: File) => void;
  onOpenSong: (song: ImportedSong) => void;
  onOpenDemo: (song: DemoSong) => void;
  isGenerating: boolean;
}

export const MainMenu: React.FC<MainMenuProps> = ({ 
  onStartTutorial, 
  onGenerate, 
  onOpenSettings, 
  onPlayLevel,
  onImportFile,
  onOpenSong,
  onOpenDemo,
  isGenerating 
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [songs, setSongs] = useState<ImportedSong[]>([]);
  const isDragging = useFileDrop(onImportFile);
  const isTouch = useTouchScreen();

  useEffect(() => {
    listSongs().then(setSongs, error => console.warn('Could not read imported songs', error));
  }, []);

  const handleDelete = async (song: ImportedSong) => {
    if (!window.confirm(`Remove "${song.title}" and its best scores from this browser? The original file is not touched.`)) return;
    try {
      await deleteSong(song.id);
      forgetSong(song.id);
      setSongs(current => current.filter(({ id }) => id !== song.id));
    } catch (error) {
      console.warn('Could not remove the song', error);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 relative overflow-hidden">
      {/* Decorative Grid Background */}
      <div className="absolute inset-0 z-0 opacity-20 pointer-events-none" 
           style={{ 
             backgroundImage: 'linear-gradient(rgba(0, 243, 255, 0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(0, 243, 255, 0.1) 1px, transparent 1px)',
             backgroundSize: '40px 40px'
           }}>
      </div>
      <div className="absolute inset-0 z-0 bg-gradient-to-b from-transparent via-transparent to-[#050508] pointer-events-none"></div>

      <div className="z-10 text-center max-w-xl w-full">
        <div className="mb-8 relative group">
          <h1 className="text-6xl sm:text-7xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-[#00f3ff] to-[#ff00ff] drop-shadow-[0_0_20px_rgba(0,243,255,0.5)] transform -skew-x-12">
            NEON FLOW
          </h1>
          <div className="text-sm font-mono text-gray-400 tracking-[0.25em] sm:tracking-[0.5em] mt-2 uppercase">Procedural Rhythm Engine</div>
        </div>

        <div className="flex flex-col gap-6">
          
          {/* Main Controls */}
          <div className="p-1 border border-cyan-900/50 bg-[#0a0a12]/80 backdrop-blur-sm w-full">
            <div className="p-4 sm:p-6 border border-cyan-500/20 flex flex-col gap-4">
              <h3 className="text-cyan-400 text-xs font-mono mb-1 uppercase tracking-widest border-b border-cyan-900 pb-2">Quick Access</h3>
              
              <div className="flex gap-4">
                <Button className="flex-1" onClick={onStartTutorial}>
                    Tutorial
                </Button>
                <Button variant="secondary" onClick={onOpenSettings}>
                    Settings
                </Button>
              </div>

              <h3 className="text-cyan-400 text-xs font-mono mt-4 mb-1 uppercase tracking-widest border-b border-cyan-900 pb-2">Your Music</h3>
              <Button onClick={() => fileInputRef.current?.click()} className={isDragging ? 'shadow-[0_0_30px_#00f3ff]' : ''}>
                {isDragging ? 'Drop to Import' : 'Import Audio'}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus"
                className="hidden"
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) onImportFile(file);
                }}
              />
              <p className="text-xs text-gray-400">
                Turns any song into a chart. {isTouch ? 'Pick a file.' : 'Pick a file or drop it here.'} It never leaves this device.
              </p>

              <h3 className="text-cyan-400 text-xs font-mono mt-4 mb-1 uppercase tracking-widest border-b border-cyan-900 pb-2">Procedural Generation</h3>
              <div className="grid grid-cols-2 gap-4">
                <Button variant="secondary" onClick={() => onGenerate("Easy")} disabled={isGenerating}>
                  Random Easy
                </Button>
                <Button variant="secondary" onClick={() => onGenerate("Hard")} disabled={isGenerating}>
                  Random Hard
                </Button>
              </div>
            </div>
          </div>

          {/* Song Library */}
          <div className="p-1 border border-gray-800 bg-[#0a0a12]/50 backdrop-blur-sm w-full">
            <div className="p-4 sm:p-6">
                <h3 className="text-gray-400 text-xs font-mono mb-4 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-2 h-2 bg-gray-500 rounded-full"></span>
                    Song Library
                </h3>
                <div className="space-y-3">
                    {songs.map(song => (
                        <div key={song.id} className="flex border border-gray-800 hover:border-[#ff00ff] bg-black/40 transition-colors">
                            <button onClick={() => onOpenSong(song)} className="flex-1 min-w-0 p-3 text-left">
                                <div className="font-bold truncate">{song.title}</div>
                                <div className="text-xs text-gray-400 font-mono">
                                    BPM: {Math.round(song.analysis.bpm * song.tempoFactor)} // {Math.floor(song.analysis.duration)}s
                                </div>
                            </button>
                            <button
                                onClick={() => handleDelete(song)}
                                aria-label={`Remove ${song.title}`}
                                className="px-4 text-gray-400 hover:text-red-400"
                            >
                                &times;
                            </button>
                        </div>
                    ))}
                    {DEMO_SONGS.map(song => (
                        <button
                            key={song.file}
                            onClick={() => onOpenDemo(song)}
                            className="block w-full p-3 text-left border border-gray-800 hover:border-[#00f3ff] hover:text-[#00f3ff] bg-black/40 transition-colors"
                        >
                            <div className="font-bold truncate">{song.title}</div>
                            <div className="text-xs text-gray-400 font-mono truncate">{song.performer} // {song.duration}s</div>
                        </button>
                    ))}
                    {PRESET_LEVELS.map((level, i) => (
                        <div key={i} 
                            onClick={() => onPlayLevel(level)}
                            className="group cursor-pointer border border-gray-800 hover:border-[#00f3ff] bg-black/40 p-3 flex justify-between items-center transition-all duration-300 hover:bg-[#00f3ff]/10">
                            <div>
                                <div className="font-bold text-white group-hover:text-[#00f3ff] transition-colors">{level.title}</div>
                                <div className="text-xs text-gray-500 font-mono">
                                    BPM: {level.bpm} // {Math.floor(level.duration)}s
                                </div>
                            </div>
                            <div className="text-right">
                                 <div className={`text-xs uppercase tracking-widest font-mono mb-1
                                    ${level.difficulty === 'Easy' ? 'text-green-400' : 
                                      level.difficulty === 'Normal' ? 'text-blue-400' : 
                                      level.difficulty === 'Hard' ? 'text-orange-400' : 'text-red-500'}`}>
                                    {level.difficulty}
                                 </div>
                                 <BestScore best={level.record ? bestOf(level.record) : null} />
                                 <div className="opacity-0 group-hover:opacity-100 text-[#00f3ff] text-xs transform translate-x-2 group-hover:translate-x-0 transition-all">
                                     START &gt;
                                 </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
