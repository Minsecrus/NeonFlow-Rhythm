import React, { useState, useEffect } from 'react';
import { GameSettings, DEFAULT_SETTINGS, SFXType, NoteSkinType, VFXIntensity } from '../types';
import { Button } from './Button';
import { CalibrationWizard, MAX_OFFSET } from './CalibrationWizard';
import { audioService } from '../services/audioService';

interface SettingsScreenProps {
  settings: GameSettings;
  onSave: (newSettings: GameSettings) => void;
  onBack: () => void;
}

type BindingField = 'keyBindings' | 'keyBindings6';
const BINDING_FIELDS: [BindingField, string][] = [['keyBindings', '4 Keys'], ['keyBindings6', '6 Keys']];

type Tab = 'GAMEPLAY' | 'AUDIO' | 'VISUALS' | 'CONTROLS';

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ settings, onSave, onBack }) => {
  const [localSettings, setLocalSettings] = useState<GameSettings>({ ...settings });
  const [activeTab, setActiveTab] = useState<Tab>('GAMEPLAY');
  const [editingKey, setEditingKey] = useState<{ field: BindingField; index: number } | null>(null);
  
  // Calibration State
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibMessage, setCalibMessage] = useState('');

  // Apply audio changes in real-time for preview
  useEffect(() => {
    audioService.setMasterVolume(localSettings.masterVolume);
    audioService.setMusicVolume(localSettings.musicVolume);
    audioService.setSfxVolume(localSettings.sfxVolume);
  }, [localSettings.masterVolume, localSettings.musicVolume, localSettings.sfxVolume]);

  const handleChange = (key: keyof GameSettings, value: any) => {
    setLocalSettings(prev => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editingKey !== null) {
        e.preventDefault();
        const { field, index } = editingKey;
        const newKey = e.key.toLowerCase();
        setLocalSettings(prev => ({ ...prev, [field]: prev[field].map((key, i) => (i === index ? newKey : key)) }));
        setEditingKey(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingKey]);

  const finishCalibration = (offset: number) => {
      handleChange('audioOffset', offset);
      setCalibMessage('Save & Exit to keep the new offset. If hits still read LATE in a song, raise it. If they read EARLY, lower it.');
      setIsCalibrating(false);
  };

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
      <div className="w-full max-w-3xl mb-8 mt-4 flex flex-col sm:flex-row gap-4 justify-between sm:items-center border-b border-gray-800 pb-4">
        <h2 className="text-3xl font-black italic tracking-tighter text-white">SYSTEM CONFIG</h2>
        <div className="flex gap-4">
            <Button variant="secondary" className="flex-1 sm:flex-none" onClick={onBack}>Cancel</Button>
            <Button className="flex-1 sm:flex-none" onClick={() => onSave(localSettings)}>Save & Exit</Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-8 w-full max-w-3xl overflow-x-auto pb-2">
        {(['GAMEPLAY', 'AUDIO', 'VISUALS', 'CONTROLS'] as Tab[]).map(tab => (
            <button
                key={tab}
                onClick={() => {
                    setActiveTab(tab);
                    setEditingKey(null);
                }}
                className={`flex-1 py-3 sm:py-2 px-1 sm:px-4 font-mono font-bold text-sm sm:text-base sm:tracking-widest border-b-2 transition-colors whitespace-nowrap
                    ${activeTab === tab ? 'border-[#00f3ff] text-[#00f3ff] bg-[#00f3ff]/5' : 'border-gray-800 text-gray-500 hover:text-gray-300'}`}
            >
                {tab}
            </button>
        ))}
      </div>

      <div className="w-full max-w-3xl bg-[#0a0a12] border border-gray-800 p-4 sm:p-8 shadow-[0_0_50px_rgba(0,0,0,0.5)] relative">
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
                    {renderSlider("Audio Offset (ms)", "audioOffset", -MAX_OFFSET, MAX_OFFSET, 1)}
                    
                    <div className="p-4 border border-cyan-900/50 bg-black/20 mt-4">
                        <div className="text-xs text-gray-400 mb-2">AUTO CALIBRATION WIZARD</div>
                        <Button
                            className="w-full text-sm py-2 disabled:opacity-40"
                            onClick={() => setIsCalibrating(true)}
                            disabled={localSettings.masterVolume === 0}
                        >
                            Start Test
                        </Button>
                        {localSettings.masterVolume === 0 && (
                            <div className="text-xs text-orange-300 mt-3">Turn up the master volume first. You need to hear the beat.</div>
                        )}
                        {calibMessage && <div role="status" className="text-xs text-cyan-300 font-mono mt-3">{calibMessage}</div>}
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
                                    onClick={async () => {
                                        handleChange('sfxType', type);
                                        await audioService.init();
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
                {BINDING_FIELDS.map(([field, label]) => (
                    <div key={field} className="mb-8">
                        <div className="text-cyan-400 text-sm font-mono mb-2 text-center">{label}</div>
                        <div className="flex justify-center gap-1 sm:gap-4">
                            {localSettings[field].map((key, index) => {
                                const isEditing = editingKey?.field === field && editingKey.index === index;
                                return (
                                    <button
                                        key={index}
                                        onClick={() => setEditingKey({ field, index })}
                                        aria-label={`${label}, lane ${index + 1}: ${key === ' ' ? 'space' : key}`}
                                        className={`w-12 h-12 sm:w-20 sm:h-20 border-2 flex items-center justify-center text-2xl font-mono uppercase transition-all
                                            ${isEditing
                                                ? 'border-[#ff00ff] text-[#ff00ff] animate-pulse shadow-[0_0_20px_#ff00ff]'
                                                : 'border-gray-700 text-white hover:border-[#00f3ff] hover:text-[#00f3ff]'}`}
                                    >
                                        {isEditing ? '...' : key}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
                <div className="mt-8 text-center text-sm text-gray-500 font-mono">
                    Click a key box to rebind. Press the desired key on your keyboard.
                </div>
                <h3 className="text-[#00f3ff] text-xs font-bold uppercase mt-8 mb-4 tracking-widest">Touch</h3>
                <p className="text-sm text-gray-400 font-mono">
                    Tap anywhere in a lane, at any height. Keep your finger down for hold notes.
                </p>
             </div>
         )}

      </div>
      {isCalibrating && (
        <CalibrationWizard
          offset={localSettings.audioOffset}
          keyBindings={localSettings.keyBindings}
          onDone={finishCalibration}
          onCancel={() => setIsCalibrating(false)}
        />
      )}
    </div>
  );
};
