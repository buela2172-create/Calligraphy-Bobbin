import { describe, expect, it } from 'vitest';
import {
  TICKS_PER_SEC,
  advanceTicks,
  applyGust,
  calculateStars,
  createInitialState,
  getActiveBlotCells,
  getContextualCoaching,
  getStarSpoolTargets,
  getTempPhaseInfo,
  previewGust,
  switchStartPoint,
  undoGust,
  waitStep,
} from '../src/core/engine';
import type { PhaseDef, ProgressMap } from '../src/core/types';
import {
  formatDurationSec,
  getCampaignSummary,
  getStudioStatus,
  mergePhaseWin,
} from '../src/storage/progress';

function makePhase(overrides: Partial<PhaseDef> = {}): PhaseDef {
  return {
    id: 99,
    level: 1,
    studioName: 'Test Studio',
    name: 'Test Phase',
    seamPattern: 'Test',
    cols: 6,
    rows: 5,
    start: { x: 0, y: 2 },
    spool: 40,
    initialTension: 45,
    tempCycle: null,
    posts: [{ x: 3, y: 2, requiredWraps: 2 }],
    walls: [],
    blots: [],
    blotterPads: [],
    oneWayTiles: [],
    hint: '',
    ...overrides,
  };
}

describe('Calligraphy Bobbin 60 TPS engine', () => {
  it('glides until hitting a post, spends 1 thread per cell, and wraps', () => {
    const phase = makePhase({
      posts: [
        { x: 3, y: 2, requiredWraps: 2 },
        { x: 2, y: 0, requiredWraps: 1 },
      ],
    });
    let state = createInitialState(phase);

    // 1st gust right: moves (0,2)->(1,2)->(2,2) [2 thread] and wraps (3,2) [+10]
    let out = applyGust(state, 'right');
    expect(out.moved).toBe(true);
    expect(out.cellsMoved).toBe(2);
    expect(out.wrapResult).toBe('success');
    expect(out.state.rigPos).toEqual({ x: 2, y: 2 });
    expect(out.state.spool).toBe(38);
    expect(out.state.posts[0].remainingWraps).toBe(1);
    expect(out.state.tension).toBeCloseTo(54.75, 1);
    state = out.state;

    // 2nd gust right while adjacent: costs 1 thread and wraps (3,2) again
    out = applyGust(state, 'right');
    expect(out.wrapResult).toBe('success');
    expect(out.state.spool).toBe(37);
    expect(out.state.posts[0].remainingWraps).toBe(0);

    // Undo restores exact prior state
    const undone = undoGust(out.state);
    expect(undone.spool).toBe(38);
    expect(undone.posts[0].remainingWraps).toBe(1);
  });

  it('slips below 30, slips above 80, and snaps above 100 (3 snaps = fail)', () => {
    const phase = makePhase({
      initialTension: 20,
      posts: [{ x: 2, y: 2, requiredWraps: 5 }],
    });

    // Slip loose (< 30)
    let state = createInitialState(phase);
    let out = applyGust(state, 'right');
    expect(out.wrapResult).toBe('slip-loose');
    expect(out.state.posts[0].remainingWraps).toBe(5);

    // Over-tight (> 80, <= 90) slips without counting
    const tightPhase = makePhase({
      initialTension: 85,
      posts: [{ x: 2, y: 2, requiredWraps: 5 }],
    });
    state = createInitialState(tightPhase);
    out = applyGust(state, 'right');
    expect(out.wrapResult).toBe('slip-tight');
    expect(out.state.posts[0].remainingWraps).toBe(5);
    expect(out.state.tension).toBeGreaterThan(90);

    // Next wrap pushes > 100 -> SNAP 1, 2, 3 -> lost
    out = applyGust(out.state, 'right');
    expect(out.wrapResult).toBe('snap');
    expect(out.state.snaps).toBe(1);
    expect(out.state.tension).toBe(55);

    // Force two more snaps
    state = { ...out.state, tension: 95 };
    out = applyGust(state, 'right');
    expect(out.state.snaps).toBe(2);

    state = { ...out.state, tension: 95 };
    out = applyGust(state, 'right');
    expect(out.state.snaps).toBe(3);
    expect(out.state.status).toBe('lost');
  });

  it('updates tension by -4/s in Warm and +2/s in Cool on fixed 60 TPS ticks', () => {
    const phase = makePhase({
      initialTension: 50,
      tempCycle: { warmSec: 5, coolSec: 5, startPhase: 'warm' },
    });
    let state = createInitialState(phase);

    expect(getTempPhaseInfo(phase, state.tick).mode).toBe('warm');
    state = advanceTicks(state, 5 * TICKS_PER_SEC);
    expect(state.tension).toBeCloseTo(30, 1);

    expect(getTempPhaseInfo(phase, state.tick).mode).toBe('cool');
    state = advanceTicks(state, 5 * TICKS_PER_SEC);
    expect(state.tension).toBeCloseTo(40, 1);
  });

  it('spreads ink deterministically, absorbs via blotter pads, and fails if an unfinished post is sealed', () => {
    const phase = makePhase({
      posts: [{ x: 3, y: 2, requiredWraps: 1 }],
      blots: [{ x: 4, y: 2, spreadIntervalSec: 4 }],
      blotterPads: [{ x: 1, y: 2 }],
    });
    let state = createInitialState(phase);

    // At t=0 only (4,2) is blotted
    expect(getActiveBlotCells(phase, 0, [])).toEqual([{ x: 4, y: 2 }]);

    // After 4s, ink spreads up to (4,1), then right (5,2), down (4,3), left (3,2)
    // Wait 16s so ink reaches (3,2) and seals the unfinished post
    const sealed = advanceTicks(state, 16 * TICKS_PER_SEC);
    expect(sealed.status).toBe('lost');

    // Stepping across blotter pad (1,2) absorbs the blot before it spreads
    state = createInitialState(phase);
    const out = applyGust(state, 'right');
    expect(out.absorbedBlot).toBe(true);
    expect(out.state.absorbedBlotIndices).toEqual([0]);
    expect(
      getActiveBlotCells(phase, 20 * TICKS_PER_SEC, out.state.absorbedBlotIndices)
    ).toEqual([]);
  });

  it('redirects mid-gust on one-way tiles and supports alternate starts', () => {
    const phase = makePhase({
      cols: 6,
      rows: 5,
      start: { x: 0, y: 1 },
      alternateStart: { x: 5, y: 1 },
      posts: [{ x: 3, y: 4, requiredWraps: 1 }],
      oneWayTiles: [{ x: 3, y: 1, dir: 'down' }],
    });

    let state = createInitialState(phase, 0);
    expect(state.rigPos).toEqual({ x: 0, y: 1 });
    state = switchStartPoint(state);
    expect(state.rigPos).toEqual({ x: 5, y: 1 });
    state = switchStartPoint(state);
    expect(state.rigPos).toEqual({ x: 0, y: 1 });

    // Gust right -> hits (3,1) one-way down -> glides down and wraps (3,4) at (3,3)
    const out = applyGust(state, 'right');
    expect(out.state.rigPos).toEqual({ x: 3, y: 3 });
    expect(out.state.status).toBe('won');
  });

  it('scores stars by remaining spool percentage', () => {
    expect(calculateStars(30, 100)).toBe(3); // 30% > 25%
    expect(calculateStars(25, 100)).toBe(2); // 25% <= 25%, > 10%
    expect(calculateStars(10, 100)).toBe(1); // 10% <= 10%
  });

  it('computes exact integer spool targets matching calculateStars thresholds', () => {
    for (const initial of [30, 40, 45, 55, 72, 100]) {
      const { twoStar, threeStar } = getStarSpoolTargets(initial);
      expect(calculateStars(threeStar, initial)).toBe(3);
      expect(calculateStars(threeStar - 1, initial)).toBe(2);
      expect(calculateStars(twoStar, initial)).toBe(2);
      expect(calculateStars(twoStar - 1, initial)).toBe(1);
    }
  });

  it('previews gust path, target post, wrap outcome, and blocked moves without mutating state', () => {
    const phase = makePhase({
      cols: 6,
      rows: 5,
      start: { x: 0, y: 1 },
      initialTension: 45,
      posts: [{ x: 3, y: 4, requiredWraps: 1 }],
      oneWayTiles: [{ x: 3, y: 1, dir: 'down' }],
      walls: [{ x: 0, y: 0 }],
    });
    const state = createInitialState(phase);

    // Blocked upward by wall
    const blocked = previewGust(state, 'up');
    expect(blocked.valid).toBe(false);
    expect(blocked.spoolCost).toBe(0);
    expect(blocked.targetPost).toBeNull();

    // Redirected right -> down -> wraps post at (3,4)
    const rightPreview = previewGust(state, 'right');
    expect(rightPreview.valid).toBe(true);
    expect(rightPreview.endPos).toEqual({ x: 3, y: 3 });
    expect(rightPreview.targetPost).toEqual({ x: 3, y: 4 });
    expect(rightPreview.wrapResult).toBe('success');
    expect(rightPreview.spoolCost).toBe(5);
    expect(rightPreview.pathPoints).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
    ]);

    // Original state must remain completely untouched
    expect(state.rigPos).toEqual({ x: 0, y: 1 });
    expect(state.spool).toBe(40);
    expect(state.posts[0].remainingWraps).toBe(1);
  });

  it('records waitStep in undo history and restores tick, tension, and playing status', () => {
    const phase = makePhase({
      initialTension: 50,
      tempCycle: { warmSec: 5, coolSec: 5, startPhase: 'warm' },
      posts: [{ x: 3, y: 2, requiredWraps: 1 }],
      blots: [{ x: 4, y: 2, spreadIntervalSec: 1 }],
    });
    let state = createInitialState(phase);

    // Wait 1s in warm mode: -4 tension, +60 ticks, pushed to history
    state = waitStep(state, 1);
    expect(state.tick).toBe(TICKS_PER_SEC);
    expect(state.tension).toBeCloseTo(46, 1);
    expect(state.history).toHaveLength(1);

    // Waiting 3 more seconds allows blot to reach post (3,2) and lose
    state = waitStep(state, 3);
    expect(state.status).toBe('lost');
    expect(state.history).toHaveLength(2);

    // Undo restores playing state before the fatal wait
    const undone = undoGust(state);
    expect(undone.status).toBe('playing');
    expect(undone.tick).toBe(TICKS_PER_SEC);
    expect(undone.tension).toBeCloseTo(46, 1);
    expect(undone.history).toHaveLength(1);
  });

  it('summarizes campaign progress and studio completion/mastery seals', () => {
    const phases = [
      makePhase({ id: 1, level: 1 }),
      makePhase({ id: 2, level: 1 }),
      makePhase({ id: 5, level: 2 }),
      makePhase({ id: 6, level: 2 }),
    ];
    const progress: ProgressMap = {
      1: { bestStars: 3, bestSpoolLeft: 20 },
      2: { bestStars: 3, bestSpoolLeft: 18 },
      5: { bestStars: 2, bestSpoolLeft: 10 },
    };

    const summary = getCampaignSummary(progress, phases);
    expect(summary).toEqual({
      clearedCount: 3,
      totalPhases: 4,
      totalStars: 8,
      maxStars: 12,
      pct: 67,
    });

    const studio1 = getStudioStatus(progress, phases, 1);
    expect(studio1.allCleared).toBe(true);
    expect(studio1.mastered).toBe(true);
    expect(studio1.stars).toBe(6);

    const studio2 = getStudioStatus(progress, phases, 2);
    expect(studio2.allCleared).toBe(false);
    expect(studio2.mastered).toBe(false);
    expect(studio2.clearedCount).toBe(1);
  });

  it('merges best spool, best moves, and fastest time while preserving backwards compatibility', () => {
    const first = mergePhaseWin(undefined, 2, 12, 8, 14.5);
    expect(first).toEqual({
      bestStars: 2,
      bestSpoolLeft: 12,
      bestMoves: 8,
      bestTimeSec: 14.5,
    });

    // Better spool + fewer moves, slower time -> keep faster time
    const second = mergePhaseWin(first, 3, 18, 6, 20.0);
    expect(second).toEqual({
      bestStars: 3,
      bestSpoolLeft: 18,
      bestMoves: 6,
      bestTimeSec: 14.5,
    });

    // Legacy saved entry without bestMoves / bestTimeSec
    const legacy = mergePhaseWin({ bestStars: 3, bestSpoolLeft: 20 }, 2, 15, 7, 9.2);
    expect(legacy).toEqual({
      bestStars: 3,
      bestSpoolLeft: 20,
      bestMoves: 7,
      bestTimeSec: 9.2,
    });

    expect(formatDurationSec(8.34)).toBe('8.3s');
    expect(formatDurationSec(75)).toBe('1m 15s');
  });

  it('provides contextual coaching for loose/tight tension, snap risk, and imminent ink threats', () => {
    const loose = createInitialState(makePhase({ initialTension: 20 }));
    expect(getContextualCoaching(loose)).toContain('Below 30');

    const tight = createInitialState(makePhase({ initialTension: 84 }));
    expect(getContextualCoaching(tight)).toContain('Above 80');

    const snapRisk = createInitialState(makePhase({ initialTension: 93 }));
    expect(getContextualCoaching(snapRisk)).toContain('Snap risk');

    const inkThreatPhase = makePhase({
      initialTension: 50,
      posts: [{ x: 3, y: 2, requiredWraps: 1 }],
      blots: [{ x: 4, y: 2, spreadIntervalSec: 4 }],
    });
    // At 15.5s, (3,2) is <1s from being blotted (spreads at 16s via order up, right, down, left)
    const urgent = advanceTicks(createInitialState(inkThreatPhase), 15.5 * TICKS_PER_SEC);
    expect(getContextualCoaching(urgent)).toContain('Urgent');
  });
});
