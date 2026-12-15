export type Direction = 'up' | 'right' | 'down' | 'left';

export interface Point {
  x: number;
  y: number;
}

export interface PostDef {
  x: number;
  y: number;
  requiredWraps: number;
}

export interface PostState extends PostDef {
  remainingWraps: number;
}

export interface TempCycleDef {
  warmSec: number;
  coolSec: number;
  startPhase?: 'warm' | 'cool';
}

export interface BlotSourceDef {
  x: number;
  y: number;
  spreadIntervalSec: number;
}

export interface OneWayTileDef {
  x: number;
  y: number;
  dir: Direction;
}

export interface PhaseDef {
  id: number;
  level: number;
  studioName: string;
  name: string;
  seamPattern: string;
  cols: number;
  rows: number;
  start: Point;
  alternateStart?: Point;
  spool: number;
  initialTension: number;
  tempCycle: TempCycleDef | null;
  posts: PostDef[];
  walls: Point[];
  blots: BlotSourceDef[];
  blotterPads: Point[];
  oneWayTiles: OneWayTileDef[];
  hint: string;
}

export interface PhaseSnapshot {
  rigPos: Point;
  posts: PostState[];
  spool: number;
  tension: number;
  snaps: number;
  tick: number;
  absorbedBlotIndices: number[];
  usedPadIndices: number[];
  seamTrail: Point[];
}

export interface PhaseState {
  phase: PhaseDef;
  rigPos: Point;
  activeStartIndex: 0 | 1;
  posts: PostState[];
  spool: number;
  tension: number;
  snaps: number;
  maxSnaps: number;
  tick: number;
  absorbedBlotIndices: number[];
  usedPadIndices: number[];
  seamTrail: Point[];
  status: 'playing' | 'won' | 'lost';
  lastMessage: string;
  history: PhaseSnapshot[];
}

export interface GustOutcome {
  moved: boolean;
  cellsMoved: number;
  wrapped: boolean;
  wrapResult?: 'success' | 'slip-loose' | 'slip-tight' | 'snap' | 'already-done';
  targetPost?: Point;
  absorbedBlot: boolean;
  pathSteps: Point[];
  state: PhaseState;
}

export interface GustPreview {
  valid: boolean;
  pathPoints: Point[];
  endPos: Point;
  spoolCost: number;
  targetPost: Point | null;
  wrapResult?: GustOutcome['wrapResult'];
  willAbsorbBlot: boolean;
  willLose: boolean;
}

export type SolverAction =
  | { type: 'gust'; dir: Direction }
  | { type: 'wait'; seconds: number };

export interface SolveResult {
  solvable: boolean;
  spoolLeft: number;
  spoolRatio: number;
  actions: SolverAction[];
  usedStartIndex: 0 | 1;
}

export interface PhaseProgress {
  bestStars: number;
  bestSpoolLeft: number;
  bestMoves?: number;
  bestTimeSec?: number;
}

export type ProgressMap = Record<number, PhaseProgress>;
