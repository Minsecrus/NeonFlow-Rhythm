import React from 'react';
import { Button } from './Button';
import { GameResult } from '../types';

interface ResultsScreenProps {
  result: GameResult;
  onRetry: () => void;
  onMenu: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({ result, onRetry, onMenu }) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-[#050508] relative">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_#1a1a3a_0%,_#050508_70%)]"></div>
      
      <div className="z-10 w-full max-w-2xl border border-[#00f3ff]/30 bg-[#0a0a12]/90 backdrop-blur-xl p-1 relative">
        {/* Corner Accents */}
        <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-[#00f3ff]"></div>
        <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-[#00f3ff]"></div>
        <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-[#00f3ff]"></div>
        <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-[#00f3ff]"></div>

        <div className="p-4 py-8 sm:p-8 flex flex-col items-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-2 uppercase tracking-widest text-center">Mission Complete</h2>
          <p className="text-[#00f3ff] font-mono mb-8 text-xl text-center break-words max-w-full">{result.levelTitle}</p>
          
          <div className="grid sm:grid-cols-2 gap-8 sm:gap-12 w-full mb-10">
            <div className="text-center">
              <div className="text-6xl font-black text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.5)]">
                {result.score}
              </div>
              <div className="text-gray-500 text-xs uppercase tracking-widest mt-2">Final Score</div>
            </div>
            
            <div className="flex flex-col justify-center space-y-2 font-mono text-sm">
              <div className="flex justify-between border-b border-gray-800 pb-1">
                <span className="text-[#ff00ff]">PERFECT</span>
                <span>{result.perfect}</span>
              </div>
              <div className="flex justify-between border-b border-gray-800 pb-1">
                <span className="text-[#00f3ff]">GOOD</span>
                <span>{result.good}</span>
              </div>
              <div className="flex justify-between border-b border-gray-800 pb-1">
                <span className="text-red-500">MISS</span>
                <span>{result.miss}</span>
              </div>
              <div className="flex justify-between pt-2">
                <span className="text-yellow-400">MAX COMBO</span>
                <span>{result.maxCombo}</span>
              </div>
            </div>
          </div>

          <div className="flex gap-4 w-full">
            <Button variant="secondary" onClick={onMenu} className="w-full">
              Main Menu
            </Button>
            <Button onClick={onRetry} className="w-full">
              Retry
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
