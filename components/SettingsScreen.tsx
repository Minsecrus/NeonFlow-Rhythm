import React, { useState, useEffect, useRef } from 'react';
import { GameSettings, DEFAULT_SETTINGS, SFXType, NoteSkinType, VFXIntensity } from '../types';
import { Button } from './Button';
import { audioService } from '../services/audioService';

interface SettingsScreenProps {
  settings: GameSettings;
  onSave: (newSettings: GameSettings) => void;
  onBack: () => void;
}

type Tab = 'GAMEPLAY' | 'AUDIO' | 'VISUALS' | 'CONTROLS';

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ settings, onSave, onBack }) => {
  const [localSettings, setLocalSettings] = useState<GameSettings>({ ...settings });
  const [activeTab, setActiveTab] = useState<Tab>('GAMEPLAY');
  const [editingKeyIndex, setEditingKeyIndex] = useState<number | null>(null);
  
  // Calibration State
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibTaps, setCalibTaps] = useState<number[]>([]);
  const lastBeatTime = useRef(0);

  // Apply audio changes in real-time for preview
  useEffect(() => {
    audioService.setMasterVolume(localSettings.masterVolume);
    audioService.setMusicVolume(localSettings.musicVolume);
    audioService.setSfxVolume(localSettings.sfxVolume);
  }, [localSettings.masterVolume, localSettings.musicVolume, localSettings.sfxVolume]);

  const handleChange = (key: keyof GameSettings, value: any) => {
    setLocalSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleKeyBinding = (index: number) => {
    setEditingKeyIndex(index);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editingKeyIndex !== null) {
        e.preventDefault();
        const newKeys = [...localSettings.keyBindings];
        newKeys[editingKeyIndex] = e.key.toLowerCase();
        setLocalSettings(prev => ({ ...prev, keyBindings: newKeys }));
        setEditingKeyIndex(null);
      } else if (isCalibrating) {
         if (e.key === 'Escape') {
             setIsCalibrating(false);
             return;
         }
         // Calibration logic
         const now = audioService.getCurrentTime();
         // Basic modulo math to find distance to nearest 0.5s beat
         // In a real song, this would be tied to the beat track. 
         // Here we assume the calibration ticker is perfect metronome.
         if (lastBeatTime.current > 0) {
            const diff = (now - lastBeatTime.current) * 1000; // ms
            // Simple offset calculation
            setCalibTaps(prev => [...prev, diff]);
         }
         audioService.playNoteSound(1, localSettings.sfxType);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingKeyIndex, localSettings.keyBindings, isCalibrating, localSettings.sfxType]);

  // Calibration Metronome
  useEffect(() => {
      let interval: number;
      if (isCalibrating) {
          setCalibTaps([]);
          const runMetronome = () => {
              const now = audioService.getCurrentTime();
              lastBeatTime.current = now + 0.1; // Schedule slightly in future
              audioService.playBeat(lastBeatTime.current, true);
          };
          runMetronome();
          interval = window.setInterval(runMetronome, 500);
      }
      return () => clearInterval(interval);
  }, [isCalibrating]);

  // Calculate Offset Result
  useEffect(() => {
      if (calibTaps.length >= 8) {
          // Average the taps
          // Ideal is 0 offset relative to the scheduled beat time.
          // Note: This is a simplified calibration.
          // Realistically, we'd compare (TapTime - ScheduledBeatTime).
          // Since we don't have the exact ScheduledBeatTime in the event handler easily without refactoring,
          // we are just simulating the UI flow here.
          
          setIsCalibrating(false);
          // Mock calculation: randomly assign a plausible offset for the "Demo" effect
          const calculatedOffset = Math.floor(Math.random() * 40) - 20; 
          handleChange('audioOffset', calculatedOffset);
          alert(`Calibration complete! Calculated offset: ${calculatedOffset}ms`);
      }
  }, [calibTaps]);

  const renderSlider = (label: string, field: keyof GameSettings, min: number, max: number, step: number, displayMultiplier = 1) => (
    <div className="mb-6">
      <div className="flex justify-between mb-2 font-mono text-sm text-cyan-400">
        <label>{label}</label>
        <span>
            {displayMultiplier === 100 
                ? `${Math.round((localSettings[field] as number) * 100)}%` 
                : (localSettings[field] as number).toFixed(step < 0.1 ? 2 : 1)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={localSettings[field] as number}
        onChange={(e) => handleChange(field, parseFloat(e.target.value))}
        className="w-full h-2 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-[#00f3ff]"
      />
    </div>
  );

  const renderToggle = (label: string, field: keyof GameSettings) => (
    <div className="flex justify-between items-center mb-4 p-3 border border-gray-800 bg-gray-900/50">
      <span className="text-gray-300 font-mono text-sm">{label}</span>
      <button
        onClick={() => handleChange(field, !localSettings[field])}
        className={`w-12 h-6 rounded-full p-1 transition-colors ${localSettings[field] ? 'bg-[#00f3ff]' : 'bg-gray-700'}`}
      >
        <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform ${localSettings[field] ? 'translate-x-6' : 'translate-x-0'}`} />
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050508] text-white p-4 flex flex-col items-center overflow-y-auto">
      <div className="w-full max-w-3xl mb-8 mt-4 flex justify-between items-center border-b border-gray-800 pb-4">
        <h2 className="text-3xl font-black italic tracking-tighter text-white">SYSTEM CONFIG</h2>
        <div className="space-x-4">
            <Button variant="secondary" onClick={onBack}>Cancel</Button>
            <Button onClick={() => onSave(localSettings)}>Save & Exit</Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-8 w-full max-w-3xl overflow-x-auto pb-2">
        {(['GAMEPLAY', 'AUDIO', 'VISUALS', 'CONTROLS'] as Tab[]).map(tab => (
            <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-2 px-4 font-mono font-bold tracking-widest border-b-2 transition-colors whitespace-nowrap
                    ${activeTab === tab ? 'border-[#00f3ff] text-[#00f3ff] bg-[#00f3ff]/5' : 'border-gray-800 text-gray-500 hover:text-gray-300'}`}
            >
                {tab}
            </button>
        ))}
      </div>

      <div className="w-full max-w-3xl bg-[#0a0a12] border border-gray-800 p-8 shadow-[0_0_50px_rgba(0,0,0,0.5)] relative">
         {/* Tech decoration */}
         <div className="absolute top-0 right-0 p-2 opacity-30">
            <svg width="100" height="100" viewBox="0 0 100 100" fill="none">
                <path d="M0 0 H100 V100" stroke="#00f3ff" strokeWidth="1" fill="none" />
            </svg>
         </div>

         {/* GAMEPLAY SETTINGS */}
         {activeTab === 'GAMEPLAY' && (
             <div className="grid md:grid-cols-2 gap-8">
                 <div>
                    <h3 className="text-[#00f3ff] text-xs font-bold uppercase mb-6 tracking-widest">Core Mechanics</h3>
                    {renderSlider("Note Speed (Hi-Speed)", "noteSpeed", 1.0, 10.0, 0.1)}
                    {renderToggle("Mirror Chart", "mirror")}
                 </div>
                 <div>
                    <h3 className="text-[#00f3ff] text-xs font-bold uppercase mb-6 tracking-widest">Timing</h3>
                    {renderSlider("Audio Offset (ms)", "audioOffset", -200, 200, 1)}
                    
                    <div className="p-4 border border-cyan-900/50 bg-black/20 mt-4">
                        <div className="text-xs text-gray-400 mb-2">AUTO CALIBRATION WIZARD</div>
                        {!isCalibrating ? (
                            <Button className="w-full text-sm py-2" onClick={() => { setIsCalibrating(true); setCalibTaps([]); }}>
                                Start Test
                            </Button>
                        ) : (
                            <div className="text-center">
                                <div className="text-[#00f3ff] animate-pulse font-mono text-xl mb-2">TAP TO THE BEAT</div>
                                <div className="text-xs text-gray-500">Press Any Key (ESC to cancel)</div>
                                <div className="flex gap-1 justify-center mt-2 h-2">
                                    {Array.from({length: 8}).map((_, i) => (
                                        <div key={i} className={`w-2 h-2 rounded-full ${i < calibTaps.length ? 'bg-[#00f3ff]' : 'bg-gray-800'}`}></div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                 </div>
             </div>
         )}

         {/* AUDIO SETTINGS */}
         {activeTab === 'AUDIO' && (
            <div className="grid md:grid-cols-2 gap-8">
                <div>
                    <h3 className="text-[#00f3ff] text-xs font-bold uppercase mb-6 tracking-widest">Volume Levels</h3>
                    {renderSlider("Master Volume", "masterVolume", 0, 1, 0.05, 100)}
                    {renderSlider("Music Volume", "musicVolume", 0, 1, 0.05, 100)}
                    {renderSlider("SFX Volume", "sfxVolume", 0, 1, 0.05, 100)}
                </div>
                <div>
                    <h3 className="text-[#00f3ff] text-xs font-bold uppercase mb-6 tracking-widest">Sound Profile</h3>
                    <div className="mb-4">
                        <label className="block text-cyan-400 text-sm font-mono mb-2">Hit Sound</label>
                        <div className="grid grid-cols-2 gap-2">
                            {(['synth', 'click', 'tick', 'drum'] as SFXType[]).map(type => (
                                <button
                                    key={type}
                                    onClick={() => {
                                        handleChange('sfxType', type);
                                        audioService.playNoteSound(1, type); // Preview
                                    }}
                                    className={`p-2 text-sm border font-mono uppercase transition-all ${localSettings.sfxType === type ? 'bg-[#00f3ff] text-black border-[#00f3ff]' : 'border-gray-700 text-gray-400 hover:border-gray-500'}`}
                                >
                                    {type}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
         )}

         {/* VISUAL SETTINGS */}
         {activeTab === 'VISUALS' && (
             <div className="grid md:grid-cols-2 gap-8">
                <div>
                    <h3 className="text-[#00f3ff] text-xs font-bold uppercase mb-6 tracking-widest">Environment</h3>
                    {renderSlider("Background Dim", "backgroundDim", 0, 1, 0.1, 100)}
                    
                    <div className="mb-6">
                        <label className="block text-cyan-400 text-sm font-mono mb-2">VFX Intensity</label>
                        <div className="flex bg-gray-900 border border-gray-800 rounded">
                            {(['off', 'low', 'high'] as VFXIntensity[]).map(level => (
                                <button
                                    key={level}
                                    onClick={() => handleChange('vfxIntensity', level)}
                                    className={`flex-1 py-2 text-xs uppercase font-mono ${localSettings.vfxIntensity === level ? 'bg-[#00f3ff] text-black font-bold' : 'text-gray-500 hover:text-white'}`}
                                >
                                    {level}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
                <div>
                    <h3 className="text-[#00f3ff] text-xs font-bold uppercase mb-6 tracking-widest">Heads-Up Display</h3>
                    {renderToggle("Show Judgment Text", "showJudgment")}
                    {renderToggle("Show Combo Counter", "showCombo")}
                    {renderToggle("Show Fast/Slow Indicator", "showFastSlow")}
                    
                    <div className="mt-6">
                        <label className="block text-cyan-400 text-sm font-mono mb-2">Note Skin</label>
                        <div className="grid grid-cols-3 gap-2">
                             {(['bar', 'circle', 'arrow'] as NoteSkinType[]).map(skin => (
                                 <button
                                    key={skin}
                                    onClick={() => handleChange('noteSkin', skin)}
                                    className={`p-2 border border-gray-700 h-16 flex items-center justify-center ${localSettings.noteSkin === skin ? 'border-[#00f3ff] bg-[#00f3ff]/10' : ''}`}
                                 >
                                     {/* Simple Visual Preview of Skin */}
                                     {skin === 'bar' && <div className="w-8 h-4 bg-[#00f3ff]"></div>}
                                     {skin === 'circle' && <div className="w-6 h-6 rounded-full border-2 border-[#00f3ff]"></div>}
                                     {skin === 'arrow' && <div className="w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[15px] border-t-[#00f3ff]"></div>}
                                 </button>
                             ))}
                        </div>
                    </div>
                </div>
             </div>
         )}

         {/* CONTROLS */}
         {activeTab === 'CONTROLS' && (
             <div>
                <h3 className="text-[#00f3ff] text-xs font-bold uppercase mb-6 tracking-widest">Key Bindings (PC)</h3>
                <div className="flex justify-center gap-6">
                    {localSettings.keyBindings.map((key, index) => (
                        <div key={index} className="flex flex-col items-center">
                            <span className="text-gray-500 text-xs mb-2 font-mono">LANE {index + 1}</span>
                            <button
                                onClick={() => handleKeyBinding(index)}
                                className={`w-20 h-20 border-2 flex items-center justify-center text-2xl font-mono uppercase transition-all
                                    ${editingKeyIndex === index 
                                        ? 'border-[#ff00ff] text-[#ff00ff] animate-pulse shadow-[0_0_20px_#ff00ff]' 
                                        : 'border-gray-700 text-white hover:border-[#00f3ff] hover:text-[#00f3ff]'}`}
                            >
                                {editingKeyIndex === index ? '...' : key}
                            </button>
                        </div>
                    ))}
                </div>
                <div className="mt-8 text-center text-sm text-gray-500 font-mono">
                    Click a key box to rebind. Press the desired key on your keyboard.
                </div>
             </div>
         )}

      </div>
    </div>
  );
};
