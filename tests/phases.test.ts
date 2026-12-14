import { describe, expect, it } from 'vitest';
import { isInBounds } from '../src/core/engine';
import { solvePhase } from '../src/core/solver';
import { PHASES } from '../src/levels';

describe('20-phase campaign integrity & >=15% spool solvability', () => {
  it('contains 20 phases across 5 studios (4 per studio)', () => {
    expect(PHASES).toHaveLength(20);
    for (let s = 1; s <= 5; s++) {
      expect(PHASES.filter((p) => p.level === s)).toHaveLength(4);
    }
  });

  it('validates all coordinates are within parchment bounds', () => {
    for (const p of PHASES) {
      expect(isInBounds(p.start, p.cols, p.rows)).toBe(true);
      if (p.alternateStart) {
        expect(isInBounds(p.alternateStart, p.cols, p.rows)).toBe(true);
      }
      for (const post of p.posts) {
        expect(isInBounds(post, p.cols, p.rows)).toBe(true);
        expect(post.requiredWraps).toBeGreaterThanOrEqual(1);
      }
      for (const wall of p.walls) {
        expect(isInBounds(wall, p.cols, p.rows)).toBe(true);
      }
      for (const blot of p.blots) {
        expect(isInBounds(blot, p.cols, p.rows)).toBe(true);
      }
      for (const pad of p.blotterPads) {
        expect(isInBounds(pad, p.cols, p.rows)).toBe(true);
      }
      for (const ow of p.oneWayTiles) {
        expect(isInBounds(ow, p.cols, p.rows)).toBe(true);
      }
    }
  });

  for (const phase of PHASES) {
    it(`Phase ${phase.id} (${phase.name}) is solvable with >= 15% spool left`, () => {
      const result = solvePhase(phase, 0.15);
      expect(result.solvable).toBe(true);
      expect(result.spoolRatio).toBeGreaterThanOrEqual(0.15);
    });
  }
});
