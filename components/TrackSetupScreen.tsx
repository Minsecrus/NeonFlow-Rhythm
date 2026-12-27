import React, { useEffect, useMemo, useState } from 'react';
import { Button } from './Button';
import { BestScore } from './BestScore';
import { TrackOverview } from './TrackOverview';
import { useFileDrop } from './useFileDrop';
import { useTouchScreen } from './useTouchScreen';
import { bindingsFor, type GameSettings, type KeyMode, type LevelData } from '../types';
import { generateChart, type ChartDifficulty } from '../services/autochart/chartGenerator.ts';
import { rescaleTempo, type TempoFactor } from '../services/autochart/rescaleTempo.ts';
import { analyzeSong, decodeSong, SongImportError, titleFromFileName } from '../services/songImport';
import { bestOf, chartKey } from '../services/records';
import { listSongs, loadSongAudio, saveSong, type ImportedSong } from '../services/songStore';
import { fetchDemoSong, type DemoSong } from '../services/demoSongs';

export type TrackSource =
  | { kind: 'file'; file: File }
  | { kind: 'library'; song: ImportedSong }
  | { kind: 'demo'; song: DemoSong };

interface TrackSetupScreenProps {
  source: TrackSource;
  settings: GameSettings;
  onKeyMode: (keyMode: KeyMode) => void;
  onFile: (file: File) => void;
  onPlay: (level: LevelData) => void;
  onBack: () => void;
}

const DIFFICULTIES: ChartDifficulty[] = ['Easy', 'Normal', 'Hard', 'Expert'];
const KEY_MODES: KeyMode[] = [4, 6];
const TEMPO_FACTORS: TempoFactor[] = [0.5, 1, 2];
const TEMPO_LABELS: Record<TempoFactor, string> = { 0.5: '1/2x', 1: '1x', 2: '2x' };
const LOW_CONFIDENCE = 0.4;

type Phase =
  | { name: 'decoding' }
  | { name: 'analyzing'; progress: number }
  | { name: 'ready'; song: ImportedSong; audio: AudioBuffer }
  | { name: 'error'; message: string };

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

// The same file always maps to the same entry, so importing it twice updates it
const songIdFor = (file: File) => `${file.name}-${file.size}-${file.lastModified}`;

export const TrackSetupScreen: React.FC<TrackSetupScreenProps> = ({ source, settings, onKeyMode, onFile, onPlay, onBack }) => {
  const [phase, setPhase] = useState<Phase>({ name: 'decoding' });
  const [difficulty, setDifficulty] = useState<ChartDifficulty>('Normal');
  const [seed, setSeed] = useState(1);
  const [notice, setNotice] = useState('');
  const isDragging = useFileDrop(onFile);
  const isTouch = useTouchScreen();
  const keys = isTouch ? 4 : settings.keyMode; // Six lanes are too many for two thumbs

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const analyzeNew = async (id: string, title: string, blob: Blob): Promise<ImportedSong> => {
      const audio = await decodeSong(blob);
      signal.throwIfAborted();
      setPhase({ name: 'analyzing', progress: 0 });
      const analysis = await analyzeSong(audio, progress => setPhase({ name: 'analyzing', progress }), signal);
      const previous = (await listSongs().catch(() => [])).find(stored => stored.id === id);
      signal.throwIfAborted();
      const sameTempo = previous && Math.abs(previous.analysis.bpm - analysis.bpm) < 1;
      const song: ImportedSong = {
        id,
        title,
        addedAt: Date.now(),
        analysis,
        tempoFactor: sameTempo ? previous.tempoFactor : 1,
      };
      setPhase({ name: 'ready', song, audio });
      return song;
    };

    const importFile = async (file: File) => {
      const song = await analyzeNew(songIdFor(file), titleFromFileName(file.name), file);
      try {
        await saveSong(song, file);
      } catch (error) {
        console.warn('Could not store the song', error);
        if (!signal.aborted) setNotice('This browser could not store the song. It will be gone when you return to the main menu.');
      }
    };

    const openDemo = async (demo: DemoSong) => {
      await analyzeNew(demo.file, demo.title, await fetchDemoSong(demo, signal));
    };

    const openFromLibrary = async (song: ImportedSong) => {
      const blob = await loadSongAudio(song.id);
      if (!blob) throw new SongImportError('The audio of this song is no longer stored. Please import it again.');
      const audio = await decodeSong(blob);
      signal.throwIfAborted();
      setPhase({ name: 'ready', song, audio });
    };

    const load = () => {
      if (source.kind === 'file') return importFile(source.file);
      return source.kind === 'demo' ? openDemo(source.song) : openFromLibrary(source.song);
    };

    setPhase({ name: 'decoding' });
    setNotice('');
    load().catch(error => {
      if (signal.aborted) return;
      console.error(error);
      setPhase({
        name: 'error',
        message: error instanceof SongImportError ? error.message : 'Something went wrong while reading this track.',
      });
    });

    return () => controller.abort();
  }, [source]);

  const song = phase.name === 'ready' ? phase.song : null;
  const analysis = useMemo(() => song && rescaleTempo(song.analysis, song.tempoFactor), [song]);
  const charts = useMemo(
    () => analysis && new Map(DIFFICULTIES.map(d => [d, generateChart(analysis, { difficulty: d, seed, keys })])),
    [analysis, seed, keys],
  );
  const notes = charts?.get(difficulty) ?? [];
  const recordFor = ({ id, tempoFactor }: ImportedSong, d: ChartDifficulty) => ({ song: id, chart: chartKey(keys, d, tempoFactor) });

  const changeTempo = (tempoFactor: TempoFactor) => {
    if (phase.name !== 'ready') return;
    const updated = { ...phase.song, tempoFactor };
    setPhase({ ...phase, song: updated });
    saveSong(updated).catch(error => console.warn('Could not store the tempo', error));
  };

  const play = () => {
    if (phase.name !== 'ready' || !analysis) return;
    onPlay({
      title: phase.song.title,
      keys,
      difficulty,
      bpm: Math.round(analysis.bpm),
      duration: phase.audio.duration,
      notes,
      audio: phase.audio,
      record: recordFor(phase.song, difficulty),
    });
  };

  const title = source.kind === 'file' ? titleFromFileName(source.file.name) : source.song.title;

  return (
    <div className={`flex flex-col items-center justify-center min-h-screen p-4 ${isDragging ? 'bg-[#00f3ff]/10' : ''}`}>
      <div className="w-full max-w-2xl border border-[#00f3ff]/30 bg-[#0a0a12]/90 p-4 sm:p-8">
        <h2 className="text-3xl font-bold tracking-wider break-words mb-6">{title}</h2>

        {(phase.name === 'decoding' || phase.name === 'analyzing') && (
          <div role="status" className="font-mono text-[#00f3ff]">
            <div className="flex justify-between mb-2">
              <span>{phase.name === 'decoding' ? 'Reading audio...' : 'Listening for beats and notes...'}</span>
              {phase.name === 'analyzing' && <span>{Math.round(phase.progress * 100)}%</span>}
            </div>
            <div className="h-1 bg-gray-800 mb-8">
              <div
                className="h-full bg-[#00f3ff] transition-[width]"
                style={{ width: `${phase.name === 'analyzing' ? phase.progress * 100 : 0}%` }}
              />
            </div>
            <Button variant="secondary" onClick={onBack}>Cancel</Button>
          </div>
        )}

        {phase.name === 'error' && (
          <div role="alert">
            <p className="text-red-400 mb-8">{phase.message}</p>
            <Button variant="secondary" onClick={onBack}>Main Menu</Button>
          </div>
        )}

        {phase.name === 'ready' && analysis && charts && (
          <>
            <TrackOverview analysis={analysis} notes={notes} />
            <div className="flex justify-between text-xs text-gray-400 font-mono mt-2 mb-6">
              <span className="text-[#00f3ff]">Loudness</span>
              <span className="text-[#ff00ff]">Note density</span>
              <span>{formatTime(analysis.duration)}</span>
            </div>

            {!isTouch && (
              <div className="flex flex-wrap items-center gap-2 font-mono text-sm mb-4">
                {KEY_MODES.map(mode => (
                  <button
                    key={mode}
                    onClick={() => onKeyMode(mode)}
                    aria-pressed={mode === keys}
                    className={`px-3 py-1 border ${mode === keys
                      ? 'border-[#00f3ff] text-[#00f3ff]'
                      : 'border-gray-700 text-gray-400 hover:border-gray-400'}`}
                  >
                    {mode} Keys
                  </button>
                ))}
                <span className="ml-2 text-gray-400 uppercase">
                  {bindingsFor(settings, keys).map(key => (key === ' ' ? 'space' : key)).join(' ')}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
              {DIFFICULTIES.map(option => {
                const count = charts.get(option)!.length;
                return (
                  <button
                    key={option}
                    onClick={() => setDifficulty(option)}
                    aria-pressed={option === difficulty}
                    className={`p-3 border font-mono transition-colors ${option === difficulty
                      ? 'border-[#00f3ff] bg-[#00f3ff]/10 text-[#00f3ff]'
                      : 'border-gray-700 text-gray-300 hover:border-gray-400'}`}
                  >
                    <div className="uppercase tracking-widest">{option}</div>
                    <div className="text-xs text-gray-400">{count} notes</div>
                    <div className="text-xs text-gray-400">{(count / analysis.duration).toFixed(1)} / sec</div>
                    <BestScore best={bestOf(recordFor(phase.song, option))} />
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-sm mb-2">
              <span className="text-gray-300 mr-2">{Math.round(analysis.bpm)} BPM</span>
              {TEMPO_FACTORS.map(factor => (
                <button
                  key={factor}
                  onClick={() => changeTempo(factor)}
                  aria-pressed={factor === phase.song.tempoFactor}
                  className={`px-3 py-2 sm:py-1 border ${factor === phase.song.tempoFactor
                    ? 'border-[#00f3ff] text-[#00f3ff]'
                    : 'border-gray-700 text-gray-400 hover:border-gray-400'}`}
                >
                  {TEMPO_LABELS[factor]}
                </button>
              ))}
              <button
                onClick={() => setSeed(value => value + 1)}
                className="ml-auto px-3 py-2 sm:py-1 border border-gray-700 text-gray-300 hover:border-gray-400"
              >
                New Pattern
              </button>
            </div>
            <p className="text-xs text-gray-400 mb-6">
              {analysis.confidence < LOW_CONFIDENCE
                ? 'The beat is hard to follow in this track, so the chart may feel irregular.'
                : 'If the beat feels twice too fast or too slow, change the tempo.'}
            </p>

            {notice && <p role="status" className="text-sm text-orange-300 mb-6">{notice}</p>}
            {notes.length === 0 && (
              <p role="alert" className="text-red-400 mb-6">No playable notes were found in this track.</p>
            )}

            <div className="flex gap-4">
              <Button variant="secondary" className="flex-1" onClick={onBack}>Main Menu</Button>
              <Button className="flex-1 disabled:opacity-40" onClick={play} disabled={notes.length === 0}>Play</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
