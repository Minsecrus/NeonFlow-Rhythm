import { LevelData, Note } from "../types";

// Music Theory Constants
const PATTERNS = {
  BASIC: [
    [1, 0, 0, 0], // On beat
    [1, 0, 1, 0], // Every 2 beats
    [1, 1, 1, 1], // Every beat
  ],
  SYNCOPATED: [
    [1, 0, 0, 1],
    [0, 1, 1, 0],
    [0, 0, 1, 0],
  ],
  STREAM: [
    [1, 1, 1, 1, 1, 1, 1, 1] // 1/2 beat stream
  ]
};

interface GenConfig {
  bpm: number;
  difficulty: 'Easy' | 'Hard';
  density: number; // 0 to 1
  holdChance: number; // 0 to 1
  chordChance: number; // 0 to 1
}

const CONFIGS: Record<string, GenConfig> = {
  Easy: {
    bpm: 120,
    difficulty: 'Easy',
    density: 0.4,
    holdChance: 0.2,
    chordChance: 0.0, // No chords in easy
  },
  Hard: {
    bpm: 160,
    difficulty: 'Hard',
    density: 0.8,
    holdChance: 0.3,
    chordChance: 0.25,
  }
};

/**
 * Procedural Rhythm Generation Algorithm
 * Uses a grid-based approach based on measures (bars) and beats.
 */
export const generateLevel = async (difficultyStr: string): Promise<LevelData> => {
  // Simulate a tiny delay for UI smoothness
  await new Promise(resolve => setTimeout(resolve, 600));

  const mode = difficultyStr === 'Hard' ? 'Hard' : 'Easy';
  const config = CONFIGS[mode];
  
  // Randomize BPM slightly for variety
  const bpm = config.bpm + Math.floor(Math.random() * 20 - 10);
  const secondsPerBeat = 60 / bpm;
  
  // Structure: Intro (4 bars) -> Verse (8 bars) -> Chorus (8 bars) -> Outro (4 bars)
  const structure = [
    { name: 'Intro', bars: 4, intensity: 0.5 },
    { name: 'Verse', bars: 8, intensity: 0.8 },
    { name: 'Chorus', bars: 8, intensity: 1.2 }, // Peak difficulty
    { name: 'Outro', bars: 4, intensity: 0.6 }
  ];

  const notes: Note[] = [];
  let currentTime = 2.0; // Start with lead-in
  let noteCounter = 0;
  
  // Track when each column is free (to prevent overlapping holds)
  const columnFreeTime = [0, 0, 0, 0];

  structure.forEach(section => {
    for (let b = 0; b < section.bars; b++) {
      // Generate a measure (4 beats)
      const isChorus = section.name === 'Chorus';
      const intensityMult = section.intensity;
      
      // Determine subdivision: Easy = 1/2 beats, Hard = 1/4 beats
      const subdivision = mode === 'Hard' && isChorus ? 4 : 2; 
      const stepTime = secondsPerBeat / (subdivision / 1); // Time per grid slot

      for (let beat = 0; beat < 4; beat++) {
        for (let sub = 0; sub < subdivision; sub++) {
          
          // Determine if we should place a note
          // Base chance * intensity * (strong beat bias)
          const isStrongBeat = sub === 0;
          let chance = config.density * intensityMult;
          if (isStrongBeat) chance *= 1.5;
          if (subdivision === 4 && sub % 2 !== 0) chance *= 0.6; // Reduce 1/16th note spam

          if (Math.random() < chance) {
            const time = currentTime;
            
            // Available columns (not busy with hold notes)
            const availableCols = [0, 1, 2, 3].filter(c => columnFreeTime[c] <= time + 0.05);
            
            if (availableCols.length > 0) {
              // Pick primary column
              // Prefer alternating hands logic roughly: 0/1 (Left) vs 2/3 (Right)
              // This is a simple random pick for now
              const col = availableCols[Math.floor(Math.random() * availableCols.length)];
              
              // Determine Type: Tap or Hold
              let duration = 0;
              if (Math.random() < config.holdChance && isStrongBeat) {
                // Hold length: 1 beat or 2 beats
                const beatsToHold = Math.random() > 0.5 ? 1 : 0.5;
                duration = beatsToHold * secondsPerBeat;
                
                // Ensure we don't hold past the song end (simplified)
                columnFreeTime[col] = time + duration + 0.1; // Add buffer
              }

              notes.push({
                id: `p-${noteCounter++}`,
                time: time,
                column: col as 0|1|2|3,
                duration: duration
              });

              // CHORDS (Hard mode only)
              if (mode === 'Hard' && Math.random() < config.chordChance && availableCols.length > 2 && duration === 0) {
                 const remaining = availableCols.filter(c => c !== col);
                 const col2 = remaining[Math.floor(Math.random() * remaining.length)];
                 notes.push({
                    id: `p-${noteCounter++}`,
                    time: time,
                    column: col2 as 0|1|2|3,
                    duration: 0
                 });
              }
            }
          }
          
          currentTime += stepTime;
        }
      }
    }
  });

  // Sort notes by time just in case
  notes.sort((a, b) => a.time - b.time);

  // Generate a cool title
  const adjectives = ["Neon", "Cyber", "Digital", "Quantum", "Void", "Neural", "Hyper"];
  const nouns = ["Pulse", "Drift", "Network", "Core", "Flux", "Signal", "Protocol"];
  const title = `${adjectives[Math.floor(Math.random()*adjectives.length)]} ${nouns[Math.floor(Math.random()*nouns.length)]} [${difficultyStr}]`;

  return {
    title: title,
    difficulty: difficultyStr,
    bpm: bpm,
    notes: notes,
    duration: currentTime + 2
  };
};
