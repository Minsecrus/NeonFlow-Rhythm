import React, { useEffect, useRef } from 'react';
import type { AudioAnalysis } from '../services/autochart/contract.ts';
import type { Note } from '../types';

interface TrackOverviewProps {
  analysis: AudioAnalysis;
  notes: Note[];
}

const WIDTH = 640;
const HEIGHT = 96;
const BAR = 4; // Pixels per time slice, including a 1px gap
const BARS = WIDTH / BAR;
const LOUDNESS_HEIGHT = 56;
const DENSITY_HEIGHT = HEIGHT - LOUDNESS_HEIGHT - 4;

/** The song at a glance: loudness on top, note density of the chosen chart below. */
export const TrackOverview: React.FC<TrackOverviewProps> = ({ analysis, notes }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    const { duration, energy } = analysis;
    const loudness = new Array<number>(BARS).fill(0);
    const density = new Array<number>(BARS).fill(0);
    const barAt = (time: number) => Math.min(BARS - 1, Math.floor((time / duration) * BARS));

    energy.values.forEach((value, i) => {
      const bar = barAt(i * energy.hop);
      loudness[bar] = Math.max(loudness[bar], value);
    });
    notes.forEach(note => density[barAt(note.time)]++);
    const peakDensity = Math.max(1, ...density);

    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    for (let bar = 0; bar < BARS; bar++) {
      const loudnessHeight = Math.max(1, loudness[bar] * LOUDNESS_HEIGHT);
      ctx.fillStyle = '#00f3ff';
      ctx.fillRect(bar * BAR, LOUDNESS_HEIGHT - loudnessHeight, BAR - 1, loudnessHeight);
      ctx.fillStyle = '#ff00ff';
      ctx.fillRect(bar * BAR, LOUDNESS_HEIGHT + 4, BAR - 1, (density[bar] / peakDensity) * DENSITY_HEIGHT);
    }
  }, [analysis, notes]);

  return (
    <canvas
      ref={canvasRef}
      width={WIDTH}
      height={HEIGHT}
      role="img"
      aria-label="Song loudness and note density over time"
      className="w-full h-24"
    />
  );
};
