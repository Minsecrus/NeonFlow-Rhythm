import React from 'react';
import { Button } from './Button';
import { BestRecord, GameResult, LevelData } from '../types';
import { accuracyOf, formatAccuracy, gradeOf } from '../services/records';
import { GRADE_COLORS } from './BestScore';

interface ResultsScreenProps {
  level: LevelData;
  result: GameResult;
  previousBest: BestRecord | null;
  onRetry: () => void;
  onMenu: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({ level, result, previousBest, onRetry, onMenu }) => {
  const accuracy = accuracyOf(result);
  const grade = gradeOf(accuracy);

  /** What a value means next to the record. Charts without a record have nothing to compare with. */
  const compare = (value: number, best: number | undefined, format: (value: number) => string) => {
    if (!level.record || value === 0) return null;
    if (best === undefined || value > best) {
      return <div className="text-sm font-mono text-yellow-300">NEW BEST{best !== undefined && `, was ${format(best)}`}</div>;
    }
    return <div className="text-sm font-mono text-gray-400">Best {format(best)}</div>;
  };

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
          <p className="text-[#00f3ff] font-mono text-xl text-center break-words max-w-full">{level.title}</p>
          <p className="text-gray-400 font-mono text-sm uppercase tracking-widest mb-8">{level.keys}K {level.difficulty}</p>

          <div className="flex items-center justify-center gap-6 mb-8">
            <div className={`text-8xl font-black italic leading-none ${GRADE_COLORS[grade]}`} aria-label={`Grade ${grade}`}>{grade}</div>
            <div>
              <div className="text-3xl font-bold font-mono text-white">{formatAccuracy(accuracy)}</div>
              <div className="text-gray-400 text-xs uppercase tracking-widest">Accuracy</div>
              {compare(accuracy, previousBest?.accuracy, formatAccuracy)}
              {result.miss === 0 && <div className="text-sm font-mono font-bold text-[#00f3ff]">FULL COMBO</div>}
            </div>
          </div>
          
          <div className="grid sm:grid-cols-2 gap-8 sm:gap-12 w-full mb-10">
            <div className="text-center">
              <div className="text-5xl sm:text-6xl font-black text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.5)]">
                {result.score}
              </div>
              <div className="text-gray-400 text-xs uppercase tracking-widest mt-2">Final Score</div>
              {compare(result.score, previousBest?.score, String)}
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
