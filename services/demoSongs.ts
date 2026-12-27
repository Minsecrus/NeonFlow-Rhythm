import { SongImportError } from './songImport';

/** A public domain recording that ships with the game. Sources are in public/songs/CREDITS.md. */
export interface DemoSong {
  file: string;
  title: string;
  performer: string;
  duration: number;
}

export const DEMO_SONGS: DemoSong[] = [
  { file: 'fur-elise.mp3', title: 'Für Elise', performer: 'V Gao', duration: 177 },
  { file: 'the-entertainer.mp3', title: 'The Entertainer', performer: 'Scott Joplin, piano roll', duration: 157 },
  { file: 'maple-leaf-rag.mp3', title: 'Maple Leaf Rag', performer: 'US Air Force Strolling Strings', duration: 125 },
  { file: 'maple-leaf-rag-1906.mp3', title: 'Maple Leaf Rag (1906)', performer: 'US Marine Band', duration: 115 },
  { file: 'the-stars-and-stripes-forever.mp3', title: 'The Stars and Stripes Forever', performer: 'US Marine Band', duration: 214 },
  { file: 'small-note-boogaloo.mp3', title: 'Small Note Boogaloo', performer: 'US Air Force Airmen of Note', duration: 402 },
];

export const fetchDemoSong = async ({ file }: DemoSong, signal: AbortSignal): Promise<Blob> => {
  // Relative to the page, which GitHub Pages serves from a subfolder
  const response = await fetch(`songs/${file}`, { signal });
  if (!response.ok) throw new SongImportError('This song could not be loaded. Check your connection and try again.');
  return response.blob();
};
