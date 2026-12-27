import React from 'react';
import type { BestRecord, Grade } from '../types';
import { formatAccuracy, gradeOf } from '../services/records';

export const GRADE_COLORS: Record<Grade, string> = {
  S: 'text-yellow-300',
  A: 'text-green-400',
  B: 'text-[#00f3ff]',
  C: 'text-orange-300',
  D: 'text-gray-300',
};

/** The player's record on one chart, small enough for a list. */
export const BestScore: React.FC<{ best: BestRecord | null }> = ({ best }) => {
  if (!best) return <div className="text-xs text-gray-500 font-mono">No record yet</div>;
  const grade = gradeOf(best.accuracy);
  return (
    <div className="text-xs text-gray-300 font-mono">
      <span className={`font-bold ${GRADE_COLORS[grade]}`}>{grade}</span> {formatAccuracy(best.accuracy)}
      {best.fullCombo && <span className="text-[#00f3ff]"> FC</span>}
      <div>{best.score}</div>
    </div>
  );
};
