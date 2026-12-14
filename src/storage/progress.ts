import type { PhaseDef, ProgressMap } from '../core/types';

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

export interface CampaignSummary {
  clearedCount: number;
  totalPhases: number;
  totalStars: number;
  maxStars: number;
  pct: number;
}

export interface StudioStatus {
  clearedCount: number;
  totalCount: number;
  stars: number;
  maxStars: number;
  allCleared: boolean;
  mastered: boolean;
}

export function getCampaignSummary(
  progress: ProgressMap,
  phases: PhaseDef[]
): CampaignSummary {
  const totalPhases = phases.length;
  const maxStars = totalPhases * 3;
  let clearedCount = 0;
  let totalStars = 0;

  for (const p of phases) {
    const entry = progress[p.id];
    if (entry && entry.bestStars > 0) {
      clearedCount++;
      totalStars += entry.bestStars;
    }
  }

  const pct = maxStars > 0 ? Math.round((totalStars / maxStars) * 100) : 0;
  return { clearedCount, totalPhases, totalStars, maxStars, pct };
}

export function getStudioStatus(
  progress: ProgressMap,
  phases: PhaseDef[],
  studioId: number
): StudioStatus {
  const studioPhases = phases.filter((p) => p.level === studioId);
  const totalCount = studioPhases.length;
  const maxStars = totalCount * 3;
  let clearedCount = 0;
  let stars = 0;

  for (const p of studioPhases) {
    const entry = progress[p.id];
    if (entry && entry.bestStars > 0) {
      clearedCount++;
      stars += entry.bestStars;
    }
  }

  return {
    clearedCount,
    totalCount,
    stars,
    maxStars,
    allCleared: totalCount > 0 && clearedCount === totalCount,
    mastered: maxStars > 0 && stars === maxStars,
  };
}
