import React, { useCallback, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { SettingsScreen } from './components/SettingsScreen';
import { MainMenu } from './components/MainMenu';
import { ResultsScreen } from './components/ResultsScreen';
import { TrackSetupScreen, type TrackSource } from './components/TrackSetupScreen';
import { generateLevel } from './services/proceduralLevelService';
import { saveResult } from './services/records';
import { loadSettings, saveSettings as storeSettings } from './services/settingsStore';
import { BestRecord, LevelData, GameResult, KeyMode, ScreenState, GameSettings } from './types';

// Default starter level
const TUTORIAL_LEVEL: LevelData = {
  title: "Neon Tutorial",
  keys: 4,
  difficulty: "Easy",
  bpm: 120,
  duration: 10,
  firstBeat: 2.0,
  notes: [
    { id: '1', time: 2.0, column: 0 },
    { id: '2', time: 3.0, column: 1 },
    { id: '3', time: 4.0, column: 2 },
    { id: '4', time: 5.0, column: 3 },
    { id: '5', time: 6.0, column: 2 },
    { id: '6', time: 6.5, column: 1 },
    { id: '7', time: 7.0, column: 0 },
    { id: '8', time: 8.0, column: 0 },
    { id: '9', time: 8.0, column: 3 },
  ]
};

const App: React.FC = () => {
  const [screen, setScreen] = useState<ScreenState>(ScreenState.MENU);
  const [currentLevel, setCurrentLevel] = useState<LevelData>(TUTORIAL_LEVEL);
  const [lastResult, setLastResult] = useState<GameResult | null>(null);
  const [previousBest, setPreviousBest] = useState<BestRecord | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [trackSource, setTrackSource] = useState<TrackSource | null>(null);

  const handleStartGame = (level: LevelData) => {
    setCurrentLevel(level);
    setScreen(ScreenState.PLAYING);
  };

  const openTrack = (source: TrackSource) => {
    setTrackSource(source);
    setScreen(ScreenState.TRACK_SETUP);
  };

  const handleImportFile = useCallback((file: File) => openTrack({ kind: 'file', file }), []);

  const handleGenerate = async (difficulty: string) => {
    setIsGenerating(true);
    try {
      const level = await generateLevel(difficulty);
      handleStartGame(level);
    } catch (e) {
      console.error(e);
      alert("Generation failed.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGameOver = (result: GameResult) => {
    setLastResult(result);
    setPreviousBest(currentLevel.record ? saveResult(currentLevel.record, result) : null);
    setScreen(ScreenState.RESULTS);
  };

  const applySettings = (newSettings: GameSettings) => {
    setSettings(newSettings);
    storeSettings(newSettings);
  };

  const saveSettings = (newSettings: GameSettings) => {
    applySettings(newSettings);
    setScreen(ScreenState.MENU);
  };

  return (
    <div className="min-h-screen w-full bg-[#050508] text-white selection:bg-cyan-500 selection:text-black">
      
      {/* Simple Processing Overlay for short generation */}
      {isGenerating && (
         <div className="fixed inset-0 z-50 bg-[#050508]/80 backdrop-blur-sm flex flex-col items-center justify-center font-mono cursor-wait">
            <div className="text-[#00f3ff] animate-pulse text-2xl font-bold tracking-widest">
               GENERATING PATTERN...
            </div>
            <div className="mt-4 w-48 h-1 bg-gray-800 overflow-hidden">
               <div className="h-full bg-[#00f3ff] animate-progress-indeterminate"></div>
            </div>
         </div>
      )}

      {/* MENU SCREEN */}
      {screen === ScreenState.MENU && (
        <MainMenu 
          onStartTutorial={() => handleStartGame(TUTORIAL_LEVEL)}
          onGenerate={handleGenerate}
          onOpenSettings={() => setScreen(ScreenState.SETTINGS)}
          onPlayLevel={handleStartGame}
          onImportFile={handleImportFile}
          onOpenSong={song => openTrack({ kind: 'library', song })}
          onOpenDemo={song => openTrack({ kind: 'demo', song })}
          isGenerating={isGenerating}
        />
      )}

      {/* TRACK SETUP SCREEN */}
      {screen === ScreenState.TRACK_SETUP && trackSource && (
        <TrackSetupScreen
          source={trackSource}
          settings={settings}
          onKeyMode={(keyMode: KeyMode) => applySettings({ ...settings, keyMode })}
          onFile={handleImportFile}
          onPlay={handleStartGame}
          onBack={() => setScreen(ScreenState.MENU)}
        />
      )}

      {/* SETTINGS SCREEN */}
      {screen === ScreenState.SETTINGS && (
          <SettingsScreen 
            settings={settings} 
            onSave={saveSettings} 
            onBack={() => setScreen(ScreenState.MENU)} 
          />
      )}

      {/* GAME SCREEN */}
      {screen === ScreenState.PLAYING && (
        <GameCanvas 
          level={currentLevel} 
          settings={settings}
          onGameOver={handleGameOver}
          onExit={() => setScreen(ScreenState.MENU)}
        />
      )}

      {/* RESULTS SCREEN */}
      {screen === ScreenState.RESULTS && lastResult && (
        <ResultsScreen 
          level={currentLevel}
          result={lastResult}
          previousBest={previousBest}
          onRetry={() => handleStartGame(currentLevel)}
          onMenu={() => setScreen(ScreenState.MENU)}
        />
      )}
    </div>
  );
};

export default App;
