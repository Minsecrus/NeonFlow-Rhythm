import React from 'react';
import { GameSettings, Judgment, LevelData, bindingsFor } from '../types';

interface HUDProps {
  score: number;
  combo: number;
  judgment: Judgment;
  timingDiff: number;
  level: LevelData;
  settings: GameSettings;
  isPaused: boolean;
  isTouch: boolean;
  onPause: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  score,
  combo,
  judgment,
  timingDiff,
  level,
  settings,
  isPaused,
  isTouch,
  onPause
}) => {
  return (
    <div className={`absolute top-0 left-0 w-full h-full pointer-events-none z-20 flex flex-col justify-between p-4 sm:p-8 max-w-4xl mx-auto left-0 right-0 transition-opacity duration-200 ${isPaused ? 'opacity-20 blur-sm' : 'opacity-100'}`}>
      
      {/* Top Bar */}
      <div className="flex justify-between items-start gap-3">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-bold font-mono text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]">
            {score.toString().padStart(7, '0')}
          </h1>
          <span className="text-sm text-cyan-400 tracking-widest uppercase">Score</span>
        </div>
        <div className="text-right min-w-0 ml-auto">
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-wider truncate max-w-[16rem]">{level.title}</h2>
          <span className="text-xs text-gray-400 uppercase tracking-[0.2em]">{level.keys}K {level.difficulty}</span>
        </div>
        {isTouch && (
          <button onClick={onPause} aria-label="Pause" className="pointer-events-auto shrink-0 w-12 h-12 flex items-center justify-center gap-1.5 border border-gray-600 bg-black/40">
            <span className="w-1.5 h-5 bg-white" />
            <span className="w-1.5 h-5 bg-white" />
          </button>
        )}
      </div>

      {/* Center Judgment Area */}
      <div className="absolute top-1/3 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center">
        {settings.showCombo && combo > 1 && (
           <div className="text-6xl font-bold font-mono text-white animate-pulse drop-shadow-[0_0_15px_#00f3ff]">
             {combo}
             <div className="text-sm text-cyan-300 tracking-widest font-normal mt-[-10px]">COMBO</div>
           </div>
        )}
        
        {settings.showJudgment && judgment !== Judgment.NONE && (
          <div className="mt-8 flex flex-col items-center">
              <div className={`text-4xl font-black tracking-widest uppercase transition-all duration-100 transform scale-110 
              ${judgment === Judgment.PERFECT ? 'text-[#ff00ff] drop-shadow-[0_0_20px_#ff00ff]' : 
                  judgment === Judgment.GOOD ? 'text-[#00f3ff] drop-shadow-[0_0_20px_#00f3ff]' : 
                  'text-red-500 drop-shadow-[0_0_10px_red]'}`}>
              {judgment}
              </div>
              {/* Fast/Slow Indicator */}
              {settings.showFastSlow && judgment !== Judgment.PERFECT && judgment !== Judgment.MISS && (
                  <div className={`text-xs font-mono mt-1 ${timingDiff < 0 ? 'text-blue-400' : 'text-orange-400'}`}>
                      {timingDiff < 0 ? 'EARLY' : 'LATE'}
                  </div>
              )}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      {!isTouch && (
        <div className="flex justify-between items-end">
          <button onClick={onPause} className="pointer-events-auto text-xs text-gray-500 hover:text-white border border-gray-800 hover:border-white px-4 py-2 transition-colors uppercase tracking-widest">
            Pause (ESC)
          </button>
          
          <div className={`flex ${level.keys === 6 ? 'gap-1' : 'gap-4'}`}>
            {bindingsFor(settings, level.keys).map((k, i) => (
              <div key={i} className={`${level.keys === 6 ? 'w-8 h-8 text-sm' : 'w-12 h-12 text-xl'} border border-gray-700 flex items-center justify-center text-gray-500 font-mono uppercase`}>
                {k}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
