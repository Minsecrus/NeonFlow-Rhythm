import { LevelData, Note } from "../types";

interface GenerationConfig {
  bpm: number;
  density: number;
  holdChance: number;
  chordChance: number;
}

const CONFIGS: Record<string, GenerationConfig> = {
  Easy: {
    bpm: 120,
    density: 0.4,
    holdChance: 0.2,
    chordChance: 0,
  },
  Hard: {
    bpm: 160,
    density: 0.8,
    holdChance: 0.3,
    chordChance: 0.25,
  },
};

export const generateLevel = async (difficultyStr: string): Promise<LevelData> => {
  await new Promise(resolve => setTimeout(resolve, 600));

  const mode = difficultyStr === "Hard" ? "Hard" : "Easy";
  const config = CONFIGS[mode];
  const bpm = config.bpm + Math.floor(Math.random() * 20 - 10);
  const secondsPerBeat = 60 / bpm;

  const structure = [
    { name: "Intro", bars: 4, intensity: 0.5 },
    { name: "Verse", bars: 8, intensity: 0.8 },
    { name: "Chorus", bars: 8, intensity: 1.2 },
    { name: "Outro", bars: 4, intensity: 0.6 },
  ];

  const notes: Note[] = [];
  const firstBeat = 2.0;
  let currentTime = firstBeat;
  let noteCounter = 0;
  const columnFreeTime = [0, 0, 0, 0];

  structure.forEach(section => {
    for (let bar = 0; bar < section.bars; bar++) {
      const isChorus = section.name === "Chorus";
      const subdivision = mode === "Hard" && isChorus ? 4 : 2;
      const stepTime = secondsPerBeat / subdivision;

      for (let beat = 0; beat < 4; beat++) {
        for (let sub = 0; sub < subdivision; sub++) {
          const isStrongBeat = sub === 0;
          let chance = config.density * section.intensity;

          if (isStrongBeat) chance *= 1.5;
          if (subdivision === 4 && sub % 2 !== 0) chance *= 0.6;

          if (Math.random() < chance) {
            const time = currentTime;
            const availableCols = [0, 1, 2, 3].filter(c => columnFreeTime[c] <= time + 0.05);

            if (availableCols.length > 0) {
              const col = availableCols[Math.floor(Math.random() * availableCols.length)];
              let duration = 0;

              if (Math.random() < config.holdChance && isStrongBeat) {
                const beatsToHold = Math.random() > 0.5 ? 1 : 0.5;
                duration = beatsToHold * secondsPerBeat;
                columnFreeTime[col] = time + duration + 0.1;
              }

              notes.push({
                id: `p-${noteCounter++}`,
                time,
                column: col as 0 | 1 | 2 | 3,
                duration,
              });

              if (mode === "Hard" && Math.random() < config.chordChance && availableCols.length > 2 && duration === 0) {
                const remaining = availableCols.filter(c => c !== col);
                const col2 = remaining[Math.floor(Math.random() * remaining.length)];

                notes.push({
                  id: `p-${noteCounter++}`,
                  time,
                  column: col2 as 0 | 1 | 2 | 3,
                  duration: 0,
                });
              }
            }
          }

          currentTime += stepTime;
        }
      }
    }
  });

  notes.sort((a, b) => a.time - b.time);

  const adjectives = ["Neon", "Cyber", "Digital", "Quantum", "Void", "Hyper"];
  const nouns = ["Pulse", "Drift", "Network", "Core", "Flux", "Signal", "Protocol"];
  const title = `${adjectives[Math.floor(Math.random() * adjectives.length)]} ${nouns[Math.floor(Math.random() * nouns.length)]} [${difficultyStr}]`;

  return {
    title,
    keys: 4,
    difficulty: difficultyStr,
    bpm,
    notes,
    duration: currentTime + 2,
    firstBeat,
  };
};
