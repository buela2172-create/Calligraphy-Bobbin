import rawPhases from './phases.json';
import type { PhaseDef } from '../core/types';

export const PHASES: PhaseDef[] = rawPhases as PhaseDef[];

export const STUDIOS = [
  { id: 1, name: 'Parchment Studio', subtitle: 'Gusts, multi-wraps & tension band' },
  { id: 2, name: "Scribe's Loft", subtitle: 'Warm & cool temperature cycles' },
  { id: 3, name: 'Inkwell Hall', subtitle: 'Spreading ink blots & blotter pads' },
  { id: 4, name: "Illuminator's Vault", subtitle: 'Tight spools & triple-wrap posts' },
  { id: 5, name: 'Grand Scriptorium', subtitle: '3s ink, twin starts & one-way gusts' },
] as const;

export function getPhaseById(id: number): PhaseDef | undefined {
  return PHASES.find((p) => p.id === id);
}
