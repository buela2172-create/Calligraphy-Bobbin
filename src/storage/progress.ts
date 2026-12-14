import type { ProgressMap } from '../core/types';

const STORAGE_KEY = 'calligraphy-bobbin-g1057-progress-v1';

export function loadProgress(): ProgressMap {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ProgressMap;
  } catch {
    return {};
  }
}

export function savePhaseWin(
  phaseId: number,
  stars: number,
  spoolLeft: number
): ProgressMap {
  const current = loadProgress();
  const prev = current[phaseId];
  const updated: ProgressMap = {
    ...current,
    [phaseId]: {
      bestStars: prev ? Math.max(prev.bestStars, stars) : stars,
      bestSpoolLeft: prev
        ? Math.max(prev.bestSpoolLeft, spoolLeft)
        : spoolLeft,
    },
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota issues
    }
  }
  return updated;
}

export function getTotalStars(progress: ProgressMap): number {
  return Object.values(progress).reduce((sum, p) => sum + p.bestStars, 0);
}
