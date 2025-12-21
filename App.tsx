import React, { useState, useEffect } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { Button } from './components/Button';
import { SettingsScreen } from './components/SettingsScreen';
import { generateLevel } from './services/geminiService';
import { PRESET_LEVELS } from './services/presetLevels';
import { LevelData, GameResult, ScreenState, GameSettings, DEFAULT_SETTINGS } from './types';

// Default starter level
const TUTORIAL_LEVEL: LevelData = {
  title: "Neon Tutorial",
  difficulty: "Easy",
  bpm: 100,
  duration: 10,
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
  const [isGenerating, setIsGenerating] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);

  const handleStartGame = (level: LevelData) => {
    setCurrentLevel(level);
    setScreen(ScreenState.PLAYING);
  };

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
    setScreen(ScreenState.RESULTS);
  };

  const saveSettings = (newSettings: GameSettings) => {
    setSettings(newSettings);
    setScreen(ScreenState.MENU);
  };

  return (
    <div className="min-h-screen w-full bg-[#050508] text-white selection:bg-cyan-500 selection:text-black">
      
      {/* Simple Processing Overlay for short generation */}
      {isGenerating && (
         <div className="fixed inset-0 z-50 bg-[#050508]/80 backdrop-blur-sm flex flex-col items-center justify-center font-mono cursor-wait">
            <div className="text-[#00f3ff] animate-pulse text-2xl font-bold tracking-widest">
               SYNTHESIZING PATTERN...
            </div>
            <div className="mt-4 w-48 h-1 bg-gray-800 overflow-hidden">
               <div className="h-full bg-[#00f3ff] animate-progress-indeterminate"></div>
            </div>
         </div>
      )}

      {/* MENU SCREEN */}
      {screen === ScreenState.MENU && (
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
                    <Button className="flex-1" onClick={() => handleStartGame(TUTORIAL_LEVEL)}>
                        Tutorial
                    </Button>
                    <Button variant="secondary" onClick={() => setScreen(ScreenState.SETTINGS)}>
                        Settings
                    </Button>
                  </div>

                  <h3 className="text-cyan-400 text-xs font-mono mt-4 mb-1 uppercase tracking-widest border-b border-cyan-900 pb-2">Procedural Generation</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Button variant="secondary" onClick={() => handleGenerate("Easy")} disabled={isGenerating}>
                      Random Easy
                    </Button>
                    <Button variant="secondary" onClick={() => handleGenerate("Hard")} disabled={isGenerating}>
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
                                onClick={() => handleStartGame(level)}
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
        <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-[#050508] relative">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_#1a1a3a_0%,_#050508_70%)]"></div>
          
          <div className="z-10 w-full max-w-2xl border border-[#00f3ff]/30 bg-[#0a0a12]/90 backdrop-blur-xl p-1 relative">
            {/* Corner Accents */}
            <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-[#00f3ff]"></div>
            <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-[#00f3ff]"></div>
            <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-[#00f3ff]"></div>
            <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-[#00f3ff]"></div>

            <div className="p-8 flex flex-col items-center">
              <h2 className="text-4xl font-bold text-white mb-2 uppercase tracking-widest">Mission Complete</h2>
              <p className="text-[#00f3ff] font-mono mb-8 text-xl">{lastResult.levelTitle}</p>
              
              <div className="grid grid-cols-2 gap-12 w-full mb-10">
                <div className="text-center">
                  <div className="text-6xl font-black text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.5)]">
                    {lastResult.score}
                  </div>
                  <div className="text-gray-500 text-xs uppercase tracking-widest mt-2">Final Score</div>
                </div>
                
                <div className="flex flex-col justify-center space-y-2 font-mono text-sm">
                  <div className="flex justify-between border-b border-gray-800 pb-1">
                    <span className="text-[#ff00ff]">PERFECT</span>
                    <span>{lastResult.perfect}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-800 pb-1">
                    <span className="text-[#00f3ff]">GOOD</span>
                    <span>{lastResult.good}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-800 pb-1">
                    <span className="text-red-500">MISS</span>
                    <span>{lastResult.miss}</span>
                  </div>
                  <div className="flex justify-between pt-2">
                    <span className="text-yellow-400">MAX COMBO</span>
                    <span>{lastResult.maxCombo}</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-4 w-full">
                <Button variant="secondary" onClick={() => setScreen(ScreenState.MENU)} className="w-full">
                  Main Menu
                </Button>
                <Button onClick={() => handleStartGame(currentLevel)} className="w-full">
                  Retry
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
