import React from 'react';
import { Button } from './Button';

interface PauseMenuProps {
  onResume: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({ onResume, onRestart, onExit }) => {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center px-4 py-2 bg-black/60 backdrop-blur-sm">
      <div className="bg-[#0a0a12] border border-[#00f3ff] p-6 sm:p-8 max-w-sm w-full max-h-full overflow-y-auto relative clip-path-polygon shadow-[0_0_50px_rgba(0,243,255,0.2)]">
        <h2 className="text-3xl font-black text-center text-white mb-6 sm:mb-8 tracking-widest italic uppercase drop-shadow-[0_0_10px_#00f3ff]">System Paused</h2>
        <div className="flex flex-col gap-4">
          <Button onClick={onResume}>Resume Mission</Button>
          <Button variant="secondary" onClick={onRestart}>Restart Sector</Button>
          <Button variant="danger" onClick={onExit}>Abort Mission</Button>
        </div>
      </div>
    </div>
  );
};
