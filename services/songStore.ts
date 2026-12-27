import type { AudioAnalysis } from './autochart/contract.ts';
import type { TempoFactor } from './autochart/rescaleTempo.ts';

/** An imported song as listed in the library. Its audio lives in a separate store. */
export interface ImportedSong {
  id: string;
  title: string;
  addedAt: number;
  analysis: AudioAnalysis;
  /** The player's correction when the tempo was heard at half or double speed. */
  tempoFactor: TempoFactor;
}

const DB_NAME = 'neonflow';
const SONGS = 'songs';
const AUDIO = 'audio';

const settled = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const openDb = (): Promise<IDBDatabase> => {
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(SONGS, { keyPath: 'id' });
    request.result.createObjectStore(AUDIO);
  };
  return settled(request);
};

const withStores = async <T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => T | Promise<T>): Promise<T> => {
  const db = await openDb();
  try {
    const tx = db.transaction([SONGS, AUDIO], mode);
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    const [result] = await Promise.all([work(tx), committed]);
    return result;
  } finally {
    db.close();
  }
};

export const listSongs = async (): Promise<ImportedSong[]> => {
  const songs = await withStores('readonly', tx => settled<ImportedSong[]>(tx.objectStore(SONGS).getAll()));
  return songs.sort((a, b) => b.addedAt - a.addedAt);
};

export const loadSongAudio = (id: string): Promise<Blob | undefined> =>
  withStores('readonly', tx => settled<Blob | undefined>(tx.objectStore(AUDIO).get(id)));

/**
 * Adds or replaces a song. Leave `audio` out to update the details of a stored song;
 * that does nothing when its audio never made it into the store.
 */
export const saveSong = (song: ImportedSong, audio?: Blob): Promise<void> =>
  withStores('readwrite', async tx => {
    if (audio) tx.objectStore(AUDIO).put(audio, song.id);
    else if (!(await settled(tx.objectStore(AUDIO).count(song.id)))) return;
    tx.objectStore(SONGS).put(song);
  });

export const deleteSong = (id: string): Promise<void> =>
  withStores('readwrite', tx => {
    tx.objectStore(SONGS).delete(id);
    tx.objectStore(AUDIO).delete(id);
  });
