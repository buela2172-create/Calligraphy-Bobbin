import type {
  BlotSourceDef,
  Direction,
  GustOutcome,
  GustPreview,
  PhaseDef,
  PhaseSnapshot,
  PhaseState,
  Point,
} from './types';

export const TICKS_PER_SEC = 60;
export const TICKS_PER_CELL = 6; // 0.1s per cell glide
export const TICKS_PER_WRAP = 6; // 0.1s per wrap pull
export const TENSION_MIN = 0;
export const TENSION_MAX = 100;
export const GREEN_MIN = 30;
export const GREEN_MAX = 80;
export const WRAP_TENSION_GAIN = 10;
export const WARM_RATE_PER_SEC = 4;
export const COOL_RATE_PER_SEC = 2;
export const GLIDE_TENSION_RELIEF = 0.5;
export const MAX_SNAPS = 3;

export const DIRECTIONS: Direction[] = ['up', 'right', 'down', 'left'];

export function dirDelta(dir: Direction): Point {
  switch (dir) {
    case 'up':
      return { x: 0, y: -1 };
    case 'right':
      return { x: 1, y: 0 };
    case 'down':
      return { x: 0, y: 1 };
    case 'left':
      return { x: -1, y: 0 };
  }
}

export function pointsEqual(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function isInBounds(p: Point, cols: number, rows: number): boolean {
  return p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;
}

export function createInitialState(
  phase: PhaseDef,
  startIndex: 0 | 1 = 0
): PhaseState {
  const startPos =
    startIndex === 1 && phase.alternateStart
      ? { ...phase.alternateStart }
      : { ...phase.start };

  return {
    phase,
    rigPos: startPos,
    activeStartIndex: startIndex === 1 && phase.alternateStart ? 1 : 0,
    posts: phase.posts.map((p) => ({
      ...p,
      remainingWraps: p.requiredWraps,
    })),
    spool: phase.spool,
    tension: phase.initialTension,
    snaps: 0,
    maxSnaps: MAX_SNAPS,
    tick: 0,
    absorbedBlotIndices: [],
    usedPadIndices: [],
    seamTrail: [startPos],
    status: 'playing',
    lastMessage: phase.hint,
    history: [],
  };
}

export function getTempPhaseInfo(
  phase: PhaseDef,
  tick: number
): { mode: 'warm' | 'cool' | 'off'; secondsLeft: number } {
  if (!phase.tempCycle) {
    return { mode: 'off', secondsLeft: 0 };
  }
  const { warmSec, coolSec, startPhase = 'warm' } = phase.tempCycle;
  const period = warmSec + coolSec;
  const elapsed = tick / TICKS_PER_SEC;
  const pos = ((elapsed % period) + period) % period;

  if (startPhase === 'warm') {
    if (pos < warmSec) {
      return { mode: 'warm', secondsLeft: Math.max(0, warmSec - pos) };
    }
    return { mode: 'cool', secondsLeft: Math.max(0, period - pos) };
  } else {
    if (pos < coolSec) {
      return { mode: 'cool', secondsLeft: Math.max(0, coolSec - pos) };
    }
    return { mode: 'warm', secondsLeft: Math.max(0, period - pos) };
  }
}

/**
 * Deterministic BFS expansion order from a blot source (up, right, down, left).
 * Blots cannot spread through walls or onto blotter pads.
 */
const spreadOrderCache = new WeakMap<PhaseDef, Point[][]>();

export function getBlotSpreadOrders(phase: PhaseDef): Point[][] {
  const cached = spreadOrderCache.get(phase);
  if (cached) return cached;

  const orders: Point[][] = phase.blots.map((source) => {
    const order: Point[] = [];
    const visited = new Set<string>();
    const queue: Point[] = [{ x: source.x, y: source.y }];
    visited.add(`${source.x},${source.y}`);

    let idx = 0;
    while (idx < queue.length) {
      const cur = queue[idx++];
      order.push(cur);

      for (const dir of DIRECTIONS) {
        const d = dirDelta(dir);
        const nxt = { x: cur.x + d.x, y: cur.y + d.y };
        if (!isInBounds(nxt, phase.cols, phase.rows)) continue;
        const key = `${nxt.x},${nxt.y}`;
        if (visited.has(key)) continue;
        if (phase.walls.some((w) => pointsEqual(w, nxt))) continue;
        if (phase.blotterPads.some((pad) => pointsEqual(pad, nxt))) continue;
        visited.add(key);
        queue.push(nxt);
      }
    }
    return order;
  });

  spreadOrderCache.set(phase, orders);
  return orders;
}

export function getBlotSpreadCount(
  source: BlotSourceDef,
  tick: number,
  maxOrderLen: number
): number {
  const intervalTicks = Math.max(1, Math.round(source.spreadIntervalSec * TICKS_PER_SEC));
  const count = 1 + Math.floor(tick / intervalTicks);
  return Math.min(count, maxOrderLen);
}

export function getActiveBlotCells(
  phase: PhaseDef,
  tick: number,
  absorbedBlotIndices: number[]
): Point[] {
  const orders = getBlotSpreadOrders(phase);
  const cells: Point[] = [];
  const seen = new Set<string>();

  phase.blots.forEach((source, idx) => {
    if (absorbedBlotIndices.includes(idx)) return;
    const order = orders[idx];
    const count = getBlotSpreadCount(source, tick, order.length);
    for (let i = 0; i < count; i++) {
      const p = order[i];
      const key = `${p.x},${p.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        cells.push(p);
      }
    }
  });

  return cells;
}

/**
 * Returns cells that ink will reach within the next 1 second (for UI warning flash).
 */
export function getImminentBlotCells(
  phase: PhaseDef,
  tick: number,
  absorbedBlotIndices: number[]
): Point[] {
  const orders = getBlotSpreadOrders(phase);
  const imminent: Point[] = [];

  phase.blots.forEach((source, idx) => {
    if (absorbedBlotIndices.includes(idx)) return;
    const order = orders[idx];
    const nowCount = getBlotSpreadCount(source, tick, order.length);
    const soonCount = getBlotSpreadCount(
      source,
      tick + TICKS_PER_SEC,
      order.length
    );
    if (soonCount > nowCount && nowCount < order.length) {
      imminent.push(order[nowCount]);
    }
  });

  return imminent;
}

function cloneSnapshot(state: PhaseState): PhaseSnapshot {
  return {
    rigPos: { ...state.rigPos },
    posts: state.posts.map((p) => ({ ...p })),
    spool: state.spool,
    tension: state.tension,
    snaps: state.snaps,
    tick: state.tick,
    absorbedBlotIndices: [...state.absorbedBlotIndices],
    usedPadIndices: [...state.usedPadIndices],
    seamTrail: state.seamTrail.map((p) => ({ ...p })),
  };
}

export function calculateStars(spoolLeft: number, initialSpool: number): number {
  const ratio = spoolLeft / initialSpool;
  if (ratio > 0.25) return 3;
  if (ratio > 0.1) return 2;
  return 1;
}

export function getStarSpoolTargets(initialSpool: number): {
  twoStar: number;
  threeStar: number;
} {
  return {
    twoStar: Math.floor(initialSpool / 10) + 1,
    threeStar: Math.floor(initialSpool / 4) + 1,
  };
}

/**
 * Advances simulation by N fixed 1/60s ticks (temperature tension drift + ink blot checks).
 */
export function advanceTicks(state: PhaseState, ticks: number): PhaseState {
  if (state.status !== 'playing' || ticks <= 0) return state;

  let { tension, tick, lastMessage } = state;
  let status: PhaseState['status'] = state.status;
  const dt = 1 / TICKS_PER_SEC;

  for (let i = 0; i < ticks; i++) {
    const temp = getTempPhaseInfo(state.phase, tick);
    if (temp.mode === 'warm') {
      tension = Math.max(TENSION_MIN, tension - WARM_RATE_PER_SEC * dt);
    } else if (temp.mode === 'cool') {
      tension = Math.min(TENSION_MAX, tension + COOL_RATE_PER_SEC * dt);
    } else {
      // Gentle ambient stabilization in Level 1 (tempCycle off)
      if (tension > 45) {
        tension = Math.max(45, tension - 2.5 * dt);
      } else if (tension < 45) {
        tension = Math.min(45, tension + 2.5 * dt);
      }
    }
    tick++;
  }

  // Check if spreading ink sealed an unfinished post
  const blotted = getActiveBlotCells(
    state.phase,
    tick,
    state.absorbedBlotIndices
  );
  for (const post of state.posts) {
    if (
      post.remainingWraps > 0 &&
      blotted.some((b) => pointsEqual(b, post))
    ) {
      status = 'lost';
      lastMessage = 'Ink blot sealed an unfinished post!';
      break;
    }
  }

  return {
    ...state,
    tension,
    tick,
    status,
    lastMessage,
  };
}

function absorbNearestActiveBlot(
  pos: Point,
  phase: PhaseDef,
  absorbed: number[]
): number | null {
  let bestIdx: number | null = null;
  let bestDist = Infinity;

  phase.blots.forEach((b, idx) => {
    if (absorbed.includes(idx)) return;
    const dist = Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

/**
 * Executes one deterministic wind gust in `dir`.
 * Moves cell-by-cell until hitting a wall, blotted cell, or post.
 */
export function applyGust(state: PhaseState, dir: Direction): GustOutcome {
  if (state.status !== 'playing') {
    return {
      moved: false,
      cellsMoved: 0,
      wrapped: false,
      absorbedBlot: false,
      pathSteps: [],
      state,
    };
  }

  const snapshot = cloneSnapshot(state);
  let working: PhaseState = {
    ...state,
    posts: state.posts.map((p) => ({ ...p })),
    absorbedBlotIndices: [...state.absorbedBlotIndices],
    usedPadIndices: [...state.usedPadIndices],
    seamTrail: state.seamTrail.map((p) => ({ ...p })),
  };

  let curPos = { ...working.rigPos };
  let curDir = dir;
  let cellsMoved = 0;
  let wrapped = false;
  let wrapResult: GustOutcome['wrapResult'] | undefined;
  let targetPost: Point | undefined;
  let absorbedBlot = false;
  const pathSteps: Point[] = [];
  const seenRedirect = new Set<string>();

  while (true) {
    const delta = dirDelta(curDir);
    const nxt: Point = { x: curPos.x + delta.x, y: curPos.y + delta.y };

    // 1. Out of bounds or wall -> stop
    if (
      !isInBounds(nxt, working.phase.cols, working.phase.rows) ||
      working.phase.walls.some((w) => pointsEqual(w, nxt))
    ) {
      break;
    }

    // 2. Active ink blot -> stop
    const activeBlots = getActiveBlotCells(
      working.phase,
      working.tick,
      working.absorbedBlotIndices
    );
    if (activeBlots.some((b) => pointsEqual(b, nxt))) {
      break;
    }

    // 3. Post -> stop at curPos and attempt wrap
    const postIdx = working.posts.findIndex((p) => pointsEqual(p, nxt));
    if (postIdx !== -1) {
      const post = working.posts[postIdx];
      targetPost = { x: post.x, y: post.y };
      if (post.remainingWraps <= 0) {
        wrapped = true;
        wrapResult = 'already-done';
        working.lastMessage = 'Post already wound — resting against peg.';
        break;
      }

      // Adjacent wrap still costs 1 thread unit if 0 cells were crossed
      if (cellsMoved === 0) {
        if (working.spool < 1) {
          working.status = 'lost';
          working.lastMessage = 'Spool ran dry before wrapping!';
          break;
        }
        working.spool -= 1;
      }

      working = advanceTicks(working, TICKS_PER_WRAP);
      if (working.status === 'lost') break;

      wrapped = true;
      const t = working.tension;

      if (t + WRAP_TENSION_GAIN > TENSION_MAX) {
        // Above 100 -> SNAP!
        wrapResult = 'snap';
        working.snaps += 1;
        working.tension = 55;
        if (working.snaps >= working.maxSnaps) {
          working.status = 'lost';
          working.lastMessage = 'Thread snapped 3 times! Spool ruined.';
        } else {
          working.lastMessage = `Thread snapped! (${working.snaps}/${working.maxSnaps} snaps)`;
        }
      } else if (t < GREEN_MIN) {
        wrapResult = 'slip-loose';
        working.lastMessage = `Too loose (${Math.round(t)}) — wrap slipped! Need ${GREEN_MIN}–${GREEN_MAX}.`;
      } else if (t > GREEN_MAX) {
        wrapResult = 'slip-tight';
        working.tension = Math.min(TENSION_MAX, t + WRAP_TENSION_GAIN);
        working.lastMessage = `Over-tight (${Math.round(t)}) — wrap slipped! Wait for Warm.`;
      } else {
        wrapResult = 'success';
        post.remainingWraps -= 1;
        working.tension = Math.min(TENSION_MAX, t + WRAP_TENSION_GAIN);
        working.seamTrail.push({ x: post.x, y: post.y });
        working.lastMessage =
          post.remainingWraps === 0
            ? 'Post finished!'
            : `Wrapped post (${post.remainingWraps} left).`;
      }
      break;
    }

    // 4. Walkable cell -> spend 1 thread and step forward
    if (working.spool < 1) {
      working.status = 'lost';
      working.lastMessage = 'Out of thread! Spool emptied.';
      break;
    }

    working.spool -= 1;
    working.tension = Math.max(TENSION_MIN, working.tension - GLIDE_TENSION_RELIEF);
    cellsMoved += 1;
    curPos = nxt;
    working.rigPos = { ...curPos };
    pathSteps.push({ ...curPos });

    working = advanceTicks(working, TICKS_PER_CELL);
    if (working.status === 'lost') break;

    // Blotter pad absorption
    const padIdx = working.phase.blotterPads.findIndex((p) =>
      pointsEqual(p, curPos)
    );
    if (padIdx !== -1 && !working.usedPadIndices.includes(padIdx)) {
      const targetBlot = absorbNearestActiveBlot(
        curPos,
        working.phase,
        working.absorbedBlotIndices
      );
      if (targetBlot !== null) {
        working.usedPadIndices.push(padIdx);
        working.absorbedBlotIndices.push(targetBlot);
        absorbedBlot = true;
        working.lastMessage = 'Blotter pad absorbed an ink blot!';
      }
    }

    // One-way gust redirect tile
    const ow = working.phase.oneWayTiles.find((o) => pointsEqual(o, curPos));
    if (ow) {
      const rKey = `${curPos.x},${curPos.y},${ow.dir}`;
      if (seenRedirect.has(rKey)) break;
      seenRedirect.add(rKey);
      curDir = ow.dir;
    }
  }

  // No-op blocked gust against a wall/blot when not wrapping
  if (cellsMoved === 0 && !wrapped && working.status === 'playing') {
    return {
      moved: false,
      cellsMoved: 0,
      wrapped: false,
      absorbedBlot: false,
      pathSteps: [],
      state,
    };
  }

  if (
    working.status === 'playing' &&
    working.posts.every((p) => p.remainingWraps === 0)
  ) {
    working.status = 'won';
    const stars = calculateStars(working.spool, working.phase.spool);
    working.lastMessage = `Seam pattern complete! (${stars}★ · ${working.spool} thread left)`;
  }

  working.history = [...state.history, snapshot];

  return {
    moved: cellsMoved > 0,
    cellsMoved,
    wrapped,
    wrapResult,
    targetPost,
    absorbedBlot,
    pathSteps,
    state: working,
  };
}

/**
 * Pure non-mutating preview of what a gust in `dir` will do from the current state.
 */
export function previewGust(state: PhaseState, dir: Direction): GustPreview {
  const outcome = applyGust(state, dir);
  const endPos = { ...outcome.state.rigPos };
  const valid =
    outcome.moved || outcome.wrapped || outcome.state.status === 'lost';
  return {
    valid,
    pathPoints: [{ ...state.rigPos }, ...outcome.pathSteps],
    endPos,
    spoolCost: state.spool - outcome.state.spool,
    targetPost: outcome.targetPost ?? null,
    wrapResult: outcome.wrapResult,
    willAbsorbBlot: outcome.absorbedBlot,
    willLose: outcome.state.status === 'lost',
  };
}

export function waitStep(state: PhaseState, seconds = 1): PhaseState {
  if (state.status !== 'playing' || seconds <= 0) return state;
  const snapshot = cloneSnapshot(state);
  const ticks = Math.max(1, Math.round(seconds * TICKS_PER_SEC));
  const advanced = advanceTicks(state, ticks);
  const msg =
    advanced.status === 'lost'
      ? advanced.lastMessage
      : `Held breath ${seconds}s — tension ${Math.round(advanced.tension)}.`;
  return {
    ...advanced,
    lastMessage: msg,
    history: [...state.history, snapshot],
  };
}

export function undoGust(state: PhaseState): PhaseState {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  return {
    ...state,
    rigPos: { ...prev.rigPos },
    posts: prev.posts.map((p) => ({ ...p })),
    spool: prev.spool,
    tension: prev.tension,
    snaps: prev.snaps,
    tick: prev.tick,
    absorbedBlotIndices: [...prev.absorbedBlotIndices],
    usedPadIndices: [...prev.usedPadIndices],
    seamTrail: prev.seamTrail.map((p) => ({ ...p })),
    status: 'playing',
    lastMessage: 'Undid last step.',
    history: state.history.slice(0, -1),
  };
}

export function switchStartPoint(state: PhaseState): PhaseState {
  if (state.history.length > 0 || !state.phase.alternateStart) {
    return state;
  }
  const nextIndex: 0 | 1 = state.activeStartIndex === 0 ? 1 : 0;
  return createInitialState(state.phase, nextIndex);
}

/**
 * Returns live contextual coaching advice based on current tension, ink threats, and start options.
 */
export function getContextualCoaching(state: PhaseState): string | null {
  if (state.status !== 'playing') return null;

  const imminent = getImminentBlotCells(
    state.phase,
    state.tick,
    state.absorbedBlotIndices
  );
  const threatensPost = state.posts.some(
    (p) => p.remainingWraps > 0 && imminent.some((imp) => pointsEqual(imp, p))
  );
  if (threatensPost) {
    return 'Urgent: Ink will seal an unfinished post in under 1s!';
  }

  if (state.tension > 90) {
    return 'Snap risk (>90): Wait for Warm air or glide before wrapping.';
  }
  if (state.tension > GREEN_MAX) {
    return 'Above 80: Wraps will slip tight — let Warm air or gliding ease tension.';
  }
  if (state.tension < GREEN_MIN) {
    return 'Below 30: Wraps will slip loose — let Cool air tighten tension first.';
  }
  if (state.phase.alternateStart && state.history.length === 0) {
    return 'Twin start available: Press Tab to toggle between start positions.';
  }
  return null;
}
