import React from 'react';
import { Button } from './Button';
import { LevelData } from '../types';
import { PRESET_LEVELS } from '../services/presetLevels';

interface MainMenuProps {
  onStartTutorial: () => void;
  onGenerate: (difficulty: string) => void;
  onOpenSettings: () => void;
  onPlayLevel: (level: LevelData) => void;
  isGenerating: boolean;
}

export const MainMenu: React.FC<MainMenuProps> = ({ 
  onStartTutorial, 
  onGenerate, 
  onOpenSettings, 
  onPlayLevel,
  isGenerating 
}) => {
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
          <h1 className="text-7xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-[#00f3ff] to-[#ff00ff] drop-shadow-[0_0_20px_rgba(0,243,255,0.5)] transform -skew-x-12">
            NEON FLOW
          </h1>
          <div className="text-sm font-mono text-gray-400 tracking-[0.5em] mt-2 uppercase">Procedural Rhythm Engine</div>
        </div>

        <div className="flex flex-col gap-6">
          
          {/* Main Controls */}
          <div className="p-1 border border-cyan-900/50 bg-[#0a0a12]/80 backdrop-blur-sm w-full">
            <div className="p-6 border border-cyan-500/20 flex flex-col gap-4">
              <h3 className="text-cyan-400 text-xs font-mono mb-1 uppercase tracking-widest border-b border-cyan-900 pb-2">Quick Access</h3>
              
              <div className="flex gap-4">
                <Button className="flex-1" onClick={onStartTutorial}>
                    Tutorial
                </Button>
                <Button variant="secondary" onClick={onOpenSettings}>
                    Settings
                </Button>
              </div>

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
            <div className="p-6">
                <h3 className="text-gray-400 text-xs font-mono mb-4 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-2 h-2 bg-gray-500 rounded-full"></span>
                    Song Library
                </h3>
                <div className="space-y-3">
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
