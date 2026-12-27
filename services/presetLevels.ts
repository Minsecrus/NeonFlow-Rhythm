import { LevelData, Note } from "../types";
import { chartKey } from "./records";

// Helper to generate patterns deterministically
// beatMap: string where '1' is note, '2' is hold start, '0' is empty.
// subdivision: 1 = quarter note, 2 = 8th note, 4 = 16th note
const generateTrack = (
  title: string, 
  bpm: number, 
  difficulty: string,
  bars: number,
  patternGenerator: (barIndex: number) => Note[]
): LevelData => {
  const notes: Note[] = [];
  const secondsPerBeat = 60 / bpm;
  
  // Lead-in time is handled by the GameCanvas, but we start placing notes at T=2.0s usually
  const START_OFFSET = 2.0;

  // Generate Notes
  for (let bar = 0; bar < bars; bar++) {
      const barNotes = patternGenerator(bar);
      // Adjust times
      barNotes.forEach(n => {
          n.time += (bar * 4 * secondsPerBeat) + START_OFFSET;
          n.id = `${title}-${bar}-${n.id}`;
      });
      notes.push(...barNotes);
  }

  notes.sort((a, b) => a.time - b.time);

  const duration = (bars * 4 * secondsPerBeat) + START_OFFSET + 2;

  return {
    title,
    keys: 4,
    difficulty,
    bpm,
    notes,
    duration,
    firstBeat: START_OFFSET,
    record: { song: `preset:${title}`, chart: chartKey(4, difficulty) }
  };
};

// --- PRESETS ---

// 1. NEON PULSE (Basic Techno)
const neonPulse = generateTrack("Neon Pulse", 128, "Normal", 16, (bar) => {
    const notes: Note[] = [];
    const secPerBeat = 60 / 128;
    
    // Simple 4/4 beat structure
    // Bar 0-3: Intro (Simple)
    // Bar 4-11: Main (Busier)
    // Bar 12-15: Outro
    
    const density = (bar >= 4 && bar < 12) ? 2 : 1; // 8th notes vs 4th notes

    for (let i = 0; i < 4; i++) { // 4 beats
        for (let j = 0; j < density; j++) {
            const time = i * secPerBeat + (j * (secPerBeat / density));
            // Simple patterns
            let col = 0;
            if (bar % 2 === 0) col = (i % 2 === 0) ? 0 : 3;
            else col = (i % 2 === 0) ? 1 : 2;

            // Add some variety in main section
            if (bar >= 4 && bar < 12 && j === 1) {
                col = (col + 2) % 4; 
            }

            notes.push({
                id: `n-${i}-${j}`,
                time: time,
                column: col as 0|1|2|3,
                duration: 0
            });
        }
    }
    return notes;
});

// 2. CYBER SPRINT (Drum & Bass)
const cyberSprint = generateTrack("Cyber Sprint", 170, "Hard", 20, (bar) => {
    const notes: Note[] = [];
    const secPerBeat = 60 / 170;
    
    // DnB Pattern: Fast, syncopated
    // Breakbeat feel: Kick on 1, Snare on 2.5 (ish)
    
    const steps = 4; // 16th notes
    const stepTime = secPerBeat / (steps/4); // Actually 16th notes = 4 per beat

    for (let i = 0; i < 16; i++) { // 16 steps in a bar
        const time = i * (secPerBeat / 4);
        
        // DnB basic rhythm logic visualization
        // 1 . . . 2 . . . 3 . . . 4 . . .
        // K . . . S . . K . . S . . . . .
        
        let placeNote = false;
        let col = 0;

        // Pattern A (Bars 0, 1, 4, 5...)
        if (bar % 4 < 2) {
            if (i === 0 || i === 10) { placeNote = true; col = 0; } // Kick
            if (i === 4 || i === 12) { placeNote = true; col = 3; } // Snare
        } 
        // Pattern B (Bars 2, 3...) - More chaotic
        else {
             if (i === 0 || i === 2 || i === 10) { placeNote = true; col = 1; }
             if (i === 4 || i === 12 || i === 15) { placeNote = true; col = 2; }
        }

        // Fillers
        if (bar > 8 && (i === 7 || i === 9)) {
            placeNote = true;
            col = (i % 2 === 0) ? 0 : 3;
        }

        if (placeNote) {
             notes.push({
                id: `dnb-${i}`,
                time: time,
                column: col as 0|1|2|3,
                duration: 0
            });
        }
    }
    return notes;
});

// 3. DIGITAL RAIN (Trance / Stream)
const digitalRain = generateTrack("Digital Rain", 140, "Expert", 24, (bar) => {
    const notes: Note[] = [];
    const secPerBeat = 60 / 140;
    
    // Constant stream 1/8th notes
    // Creates a "rain" effect descending or ascending
    
    const count = 8; // 8th notes
    for (let i = 0; i < count; i++) {
        const time = i * (secPerBeat / 2);
        
        // Pattern: 0 1 2 3 3 2 1 0
        let col = 0;
        const patternType = Math.floor(bar / 4) % 3;

        if (patternType === 0) {
            // Sweep L->R
            col = i % 4;
        } else if (patternType === 1) {
            // ZigZag
            const map = [0, 1, 2, 3, 2, 1, 0, 1];
            col = map[i];
        } else {
            // Split
            const map = [0, 3, 1, 2, 0, 3, 1, 2];
            col = map[i];
        }

        notes.push({
            id: `rain-${i}`,
            time: time,
            column: col as 0|1|2|3,
            duration: 0
        });
    }
    return notes;
});

// 4. BEETHOVEN VIRUS (Classic Remix)
const beethovenVirus = generateTrack("Beethoven Virus", 162, "Expert+", 32, (bar) => {
    const notes: Note[] = [];
    const secPerBeat = 60 / 162;
    
    // Structure based on the famous rhythm game version
    // High speed streams (16th notes) and trills
    
    const steps = 4; // 16th notes (4 per beat)
    
    // Pattern sections
    const isIntro = bar < 4;
    const isBuildUp = bar >= 4 && bar < 12;
    const isTrillSection = bar >= 12 && bar < 20;
    const isClimax = bar >= 20;

    for (let i = 0; i < 16; i++) { // 16 steps per bar
        const time = i * (secPerBeat / 4);
        
        if (isIntro) {
            // Strong chords on beat
            if (i % 4 === 0) {
                notes.push({ id: `bv-intro-${i}`, time: time, column: 0, duration: 0 });
                notes.push({ id: `bv-intro-${i}-2`, time: time, column: 3, duration: 0 });
            }
            // Filler on off-beat
            if (i % 4 === 2 && bar % 2 === 1) {
                 notes.push({ id: `bv-intro-f-${i}`, time: time, column: 1, duration: 0 });
                 notes.push({ id: `bv-intro-f-${i}-2`, time: time, column: 2, duration: 0 });
            }
        } 
        else if (isBuildUp) {
            // The famous run: 16th notes constant stream
            // Pattern: ZigZag with slight variations
            let col = 0;
            // 0 1 2 3 2 1 0 1 ...
            const seq = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3];
            // Invert every other bar
            col = (bar % 2 === 0) ? seq[i] : (3 - seq[i]);
            
            notes.push({ id: `bv-run-${i}`, time: time, column: col as 0|1|2|3, duration: 0 });
        }
        else if (isTrillSection) {
            // One hand holds/beats, other hand trills
            // Beat 0: Chord
            if (i === 0) {
                 notes.push({ id: `bv-trill-c-${i}`, time: time, column: 0, duration: 0 });
                 notes.push({ id: `bv-trill-c-${i}-2`, time: time, column: 3, duration: 0 });
            }
            
            // Fast trill in middle lanes 1-2-1-2...
            if (i % 2 === 0) { // 8th notes trill speed effectively doubled by tempo
                 const trillCol = (i % 4 === 0) ? 1 : 2;
                 notes.push({ id: `bv-trill-${i}`, time: time, column: trillCol as 0|1|2|3, duration: 0 });
            }
        }
        else if (isClimax) {
            // Full stream chaos + chords on strong beats
            const seq = [0, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 0, 3, 2, 1, 0];
            const col = seq[i];
            
            notes.push({ id: `bv-max-${i}`, time: time, column: col as 0|1|2|3, duration: 0 });
            
            // Add accent chord on beat 1 and 3
            if (i === 0 || i === 8) {
                const accentCol = (col + 2) % 4;
                notes.push({ id: `bv-max-c-${i}`, time: time, column: accentCol as 0|1|2|3, duration: 0 });
            }
        }
    }

    return notes;
});

export const PRESET_LEVELS = [neonPulse, cyberSprint, digitalRain, beethovenVirus];
