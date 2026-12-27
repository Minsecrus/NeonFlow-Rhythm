import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(pointer: coarse)');

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

/** True when fingers are the main way to point, so on phones and tablets but not on laptops with a touchscreen. */
export const useTouchScreen = (): boolean => useSyncExternalStore(subscribe, () => query.matches);
