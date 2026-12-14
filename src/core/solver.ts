import {
  DIRECTIONS,
  GREEN_MAX,
  GREEN_MIN,
  TICKS_PER_SEC,
  advanceTicks,
  applyGust,
  createInitialState,
  getBlotSpreadCount,
  getBlotSpreadOrders,
} from './engine';
import type {
  PhaseDef,
  PhaseState,
  SolveResult,
  SolverAction,
} from './types';

interface SearchNode {
  state: PhaseState;
  actions: SolverAction[];
  priority: number;
  startIndex: 0 | 1;
}

class MinHeap {
  private items: SearchNode[] = [];

  public get length(): number {
    return this.items.length;
  }

  public push(node: SearchNode): void {
    this.items.push(node);
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.items[parent].priority <= this.items[idx].priority) break;
      const tmp = this.items[parent];
      this.items[parent] = this.items[idx];
      this.items[idx] = tmp;
      idx = parent;
    }
  }

  public pop(): SearchNode | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && this.items[left].priority < this.items[smallest].priority) {
          smallest = left;
        }
        if (right < len && this.items[right].priority < this.items[smallest].priority) {
          smallest = right;
        }
        if (smallest === idx) break;
        const tmp = this.items[idx];
        this.items[idx] = this.items[smallest];
        this.items[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

function stateKey(state: PhaseState, startIndex: 0 | 1): string {
  const wraps = state.posts.map((p) => p.remainingWraps).join(',');
  const abs = state.absorbedBlotIndices.join(',');
  const pads = state.usedPadIndices.join(',');
  const tBucket = Math.floor(state.tension / 4);

  const cycleBucket = state.phase.tempCycle
    ? Math.floor(
        (state.tick %
          ((state.phase.tempCycle.warmSec + state.phase.tempCycle.coolSec) *
            TICKS_PER_SEC)) /
          60
      )
    : 0;

  const orders = getBlotSpreadOrders(state.phase);
  const blotBucket = state.phase.blots
    .map((b, i) =>
      state.absorbedBlotIndices.includes(i)
        ? 'X'
        : getBlotSpreadCount(b, state.tick, orders[i].length)
    )
    .join(',');

  return `${startIndex}|${state.rigPos.x},${state.rigPos.y}|${wraps}|${abs}|${pads}|${tBucket}|${cycleBucket}|${blotBucket}`;
}

function estimateHeuristic(state: PhaseState): number {
  let remWraps = 0;
  let nearestDist = Infinity;

  for (const p of state.posts) {
    if (p.remainingWraps > 0) {
      remWraps += p.remainingWraps;
      const d =
        Math.abs(p.x - state.rigPos.x) + Math.abs(p.y - state.rigPos.y);
      if (d < nearestDist) nearestDist = d;
    }
  }

  if (remWraps === 0) return 0;
  const usedSpool = state.phase.spool - state.spool;
  return usedSpool + remWraps * 4 + Math.max(0, nearestDist - 1);
}

/**
 * Deterministic A* / Best-First solver proving that a phase can be finished
 * with at least `minSpoolRatio` (default 15%) of the spool remaining.
 */
export function solvePhase(
  phase: PhaseDef,
  minSpoolRatio = 0.15,
  maxIterations = 60_000
): SolveResult {
  const minSpoolLeft = Math.ceil(phase.spool * minSpoolRatio);
  const startIndices: (0 | 1)[] = phase.alternateStart ? [0, 1] : [0];

  const queue = new MinHeap();
  const bestSpoolSeen = new Map<string, number>();

  for (const sIdx of startIndices) {
    const init = createInitialState(phase, sIdx);
    const key = stateKey(init, sIdx);
    bestSpoolSeen.set(key, init.spool);
    queue.push({
      state: init,
      actions: [],
      priority: estimateHeuristic(init),
      startIndex: sIdx,
    });
  }

  let iterations = 0;

  while (queue.length > 0 && iterations < maxIterations) {
    iterations++;
    const current = queue.pop()!;
    const { state, actions, startIndex } = current;

    if (state.status === 'won') {
      if (state.spool >= minSpoolLeft) {
        return {
          solvable: true,
          spoolLeft: state.spool,
          spoolRatio: state.spool / phase.spool,
          actions,
          usedStartIndex: startIndex,
        };
      }
      continue;
    }

    if (state.spool < minSpoolLeft || state.status !== 'playing') {
      continue;
    }

    // 1. Try all 4 wind gusts
    for (const dir of DIRECTIONS) {
      const outcome = applyGust(state, dir);
      if (!outcome.moved && !outcome.wrapped) continue;

      const nxt = outcome.state;
      if (nxt.status === 'lost' || nxt.snaps > 0) continue;
      if (nxt.spool < minSpoolLeft) continue;

      if (
        outcome.wrapped &&
        (outcome.wrapResult === 'slip-loose' ||
          outcome.wrapResult === 'slip-tight')
      ) {
        continue;
      }

      if (nxt.status === 'won' && nxt.spool >= minSpoolLeft) {
        return {
          solvable: true,
          spoolLeft: nxt.spool,
          spoolRatio: nxt.spool / phase.spool,
          actions: [...actions, { type: 'gust', dir }],
          usedStartIndex: startIndex,
        };
      }

      const key = stateKey(nxt, startIndex);
      const prevSpool = bestSpoolSeen.get(key);
      if (prevSpool !== undefined && prevSpool >= nxt.spool) continue;
      bestSpoolSeen.set(key, nxt.spool);

      queue.push({
        state: nxt,
        actions: [...actions, { type: 'gust', dir }],
        priority: estimateHeuristic(nxt) + actions.length * 0.25,
        startIndex,
      });
    }

    // 2. Only wait when tension is outside or near the edge of the green band
    const waitOptions =
      state.tension < GREEN_MIN
        ? [2, 4]
        : state.tension > GREEN_MAX - 8
          ? [2, 4]
          : [];

    for (const waitSec of waitOptions) {
      if (state.tick + waitSec * TICKS_PER_SEC > 90 * TICKS_PER_SEC) continue;
      const waited = advanceTicks(state, waitSec * TICKS_PER_SEC);
      if (waited.status !== 'playing') continue;

      const key = stateKey(waited, startIndex);
      const prevSpool = bestSpoolSeen.get(key);
      if (prevSpool !== undefined && prevSpool >= waited.spool) continue;
      bestSpoolSeen.set(key, waited.spool);

      queue.push({
        state: waited,
        actions: [...actions, { type: 'wait', seconds: waitSec }],
        priority: estimateHeuristic(waited) + actions.length * 0.25 + 0.5,
        startIndex,
      });
    }
  }

  return {
    solvable: false,
    spoolLeft: 0,
    spoolRatio: 0,
    actions: [],
    usedStartIndex: 0,
  };
}
