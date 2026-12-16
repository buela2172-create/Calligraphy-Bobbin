import Phaser from 'phaser';
import { soundFX } from '../audio/SoundFX';
import {
  GREEN_MAX,
  GREEN_MIN,
  TICKS_PER_SEC,
  advanceTicks,
  applyGust,
  calculateStars,
  createInitialState,
  dirDelta,
  getActiveBlotCells,
  getContextualCoaching,
  getImminentBlotCells,
  getStarSpoolTargets,
  getTempPhaseInfo,
  previewGust,
  switchStartPoint,
  undoGust,
  waitStep,
} from '../core/engine';
import type {
  Direction,
  PhaseDef,
  PhaseProgress,
  PhaseState,
  Point,
} from '../core/types';
import { getPhaseById, PHASES } from '../levels';
import {
  formatDurationSec,
  loadProgress,
  savePhaseWin,
} from '../storage/progress';
import { createFieldGuideModal } from './fieldGuide';

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  kind: 'circle' | 'stroke';
}

interface WindStreak {
  points: Point[];
  life: number;
  maxLife: number;
}

export class GameScene extends Phaser.Scene {
  private phase!: PhaseDef;
  private state!: PhaseState;

  private gridOriginX = 0;
  private gridOriginY = 0;
  private cellSize = 56;
  private tickAccumulatorMs = 0;

  // Graphics layers
  private bgGraphics!: Phaser.GameObjects.Graphics;
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private dynamicGraphics!: Phaser.GameObjects.Graphics;
  private tintOverlay!: Phaser.GameObjects.Graphics;
  private meterGraphics!: Phaser.GameObjects.Graphics;
  private modalContainer!: Phaser.GameObjects.Container;
  private guideModal: Phaser.GameObjects.Container | null = null;

  // Post counter labels
  private postLabels: Phaser.GameObjects.Text[] = [];

  // HUD text refs
  private spoolText!: Phaser.GameObjects.Text;
  private targetsText!: Phaser.GameObjects.Text;
  private movesText!: Phaser.GameObjects.Text;
  private tensionText!: Phaser.GameObjects.Text;
  private tempText!: Phaser.GameObjects.Text;
  private snapsText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private muteBtnText!: Phaser.GameObjects.Text;
  private undoBtnText!: Phaser.GameObjects.Text;
  private hintBtnText!: Phaser.GameObjects.Text;
  private showHint = false;
  private showGridCoords = false;
  private gridCoordsContainer: Phaser.GameObjects.Container | null = null;
  private showControlsHelp = false;
  private controlsHelpContainer: Phaser.GameObjects.Container | null = null;
  private isPaused = false;
  private pauseOverlay: Phaser.GameObjects.Container | null = null;
  private bestRecord?: PhaseProgress;

  // Visual rig interpolation & swipe state
  private rigVisualPos: Point = { x: 0, y: 0 };
  private swipeStart: Point | null = null;
  private animClock = 0;
  private snapShakeTimer = 0;
  private previewDir: Direction | null = null;
  private previewLabel!: Phaser.GameObjects.Text;
  private previewBadgeBg!: Phaser.GameObjects.Graphics;
  private particles: SparkParticle[] = [];
  private windStreaks: WindStreak[] = [];
  private lastGustDir: Direction | null = null;
  private compassPulse = 0;
  private prevImminentCount = 0;

  constructor() {
    super({ key: 'GameScene' });
  }

  public init(data?: { phaseId?: number }): void {
    const id = data?.phaseId ?? 1;
    this.phase = getPhaseById(id) ?? PHASES[0];
    this.state = createInitialState(this.phase, 0);
    this.tickAccumulatorMs = 0;
    this.swipeStart = null;
    this.snapShakeTimer = 0;
    this.previewDir = null;
    this.particles = [];
    this.windStreaks = [];
    this.lastGustDir = null;
    this.compassPulse = 0;
    this.prevImminentCount = 0;
    this.guideModal = null;
    this.showHint = false;
    this.showGridCoords = false;
    this.gridCoordsContainer = null;
    this.showControlsHelp = false;
    this.controlsHelpContainer = null;
    this.isPaused = false;
    this.pauseOverlay = null;
    this.bestRecord = loadProgress()[this.phase.id];
  }

  public create(): void {
    this.computeGridLayout();
    this.rigVisualPos = this.cellCenter(this.state.rigPos);

    this.bgGraphics = this.add.graphics();
    this.boardGraphics = this.add.graphics();
    this.dynamicGraphics = this.add.graphics();
    this.tintOverlay = this.add.graphics().setDepth(20);
    this.previewBadgeBg = this.add.graphics().setDepth(24);
    this.previewLabel = this.add
      .text(0, 0, '', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fff8eb',
      })
      .setOrigin(0.5)
      .setDepth(25)
      .setVisible(false);
    this.meterGraphics = this.add.graphics().setDepth(30);
    this.modalContainer = this.add.container(0, 0).setDepth(50);

    this.buildHUD();
    this.drawStaticBoard();
    this.createPostLabels();
    this.setupInputs();
    this.refreshHUD();
  }

  private computeGridLayout(): void {
    const { width, height } = this.scale;
    const availW = width - 250; // leave space on right for tension/temp panel
    const availH = height - 200;
    this.cellSize = Math.floor(
      Math.min(availW / this.phase.cols, availH / this.phase.rows, 68)
    );
    const boardW = this.phase.cols * this.cellSize;
    const boardH = this.phase.rows * this.cellSize;
    this.gridOriginX = Math.floor(42 + (availW - boardW) / 2);
    this.gridOriginY = Math.floor(104 + (availH - boardH) / 2);
  }

  private cellCenter(p: Point): Point {
    return {
      x: this.gridOriginX + (p.x + 0.5) * this.cellSize,
      y: this.gridOriginY + (p.y + 0.5) * this.cellSize,
    };
  }

  private buildHUD(): void {
    const { width, height } = this.scale;

    // Top bar
    const topBar = this.add.graphics();
    topBar.fillStyle(0x261811, 0.96);
    topBar.lineStyle(1.5, 0x7c5938, 1);
    topBar.fillRect(0, 0, width, 86);
    topBar.lineBetween(0, 86, width, 86);

    this.makeButton(18, 22, 92, 38, '◀ Studios', 0x3f291c, () => {
      this.scene.start('TitleScene', { studio: this.phase.level });
    });

    this.add
      .text(
        126,
        18,
        `Studio ${this.phase.level} · Phase ${this.phase.id}/20 (${this.phase.seamPattern})`,
        {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#d9b98c',
        }
      )
      .setOrigin(0, 0);

    this.add
      .text(126, 36, this.phase.name, {
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#f6ebd8',
      })
      .setOrigin(0, 0);

    this.movesText = this.add
      .text(126, 64, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#d9b98c',
      })
      .setOrigin(0, 0);

    this.spoolText = this.add
      .text(width - 230, 22, '', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f4dfba',
      })
      .setOrigin(1, 0.5);

    this.targetsText = this.add
      .text(width - 230, 44, '', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#d9b98c',
      })
      .setOrigin(1, 0.5);

    this.snapsText = this.add
      .text(width - 230, 66, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#f87171',
      })
      .setOrigin(1, 0.5);

    this.makeButton(width - 208, 22, 82, 38, '? Guide', 0x3f291c, () =>
      this.toggleFieldGuide()
    );

    this.muteBtnText = this.makeButton(
      width - 116,
      22,
      98,
      38,
      soundFX.isMuted() ? '🔇 Muted' : '🔊 Sound',
      0x3f291c,
      () => {
        const muted = soundFX.toggleMute();
        this.muteBtnText.setText(muted ? '🔇 Muted' : '🔊 Sound');
      }
    );

    // Right-hand side telemetry panel (Tension meter + Thermometer + D-pad)
    const panelX = width - 208;
    const panelY = 102;
    const panelW = 188;
    const panelH = height - 204;

    const panel = this.add.graphics();
    panel.fillStyle(0x2c1d14, 0.94);
    panel.lineStyle(1.5, 0x7c5938, 1);
    panel.fillRoundedRect(panelX, panelY, panelW, panelH, 12);
    panel.strokeRoundedRect(panelX, panelY, panelW, panelH, 12);

    this.add
      .text(panelX + panelW / 2, panelY + 20, 'TENSION METER', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#d9b98c',
      })
      .setOrigin(0.5);

    const barX = width - 134;
    const barY = 140;
    const barW = 40;
    const barH = 152;
    const tickLabels: { val: number; text: string; color: string }[] = [
      { val: 100, text: '100', color: '#f87171' },
      { val: 90, text: '90!', color: '#fca5a5' },
      { val: GREEN_MAX, text: String(GREEN_MAX), color: '#4ade80' },
      { val: GREEN_MIN, text: String(GREEN_MIN), color: '#4ade80' },
      { val: 0, text: '0', color: '#60a5fa' },
    ];
    for (const tk of tickLabels) {
      const ty = barY + barH * (1 - tk.val / 100);
      this.add
        .text(barX - 7, ty, tk.text, {
          fontSize: '10px',
          fontStyle: 'bold',
          color: tk.color,
        })
        .setOrigin(1, 0.5);
    }
    this.add
      .text(
        barX + barW + 8,
        barY + barH * (1 - (GREEN_MIN + GREEN_MAX) / 200),
        'SAFE',
        {
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#4ade80',
        }
      )
      .setOrigin(0, 0.5);

    this.tensionText = this.add
      .text(panelX + panelW / 2, panelY + 216, '', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#4ade80',
      })
      .setOrigin(0.5);

    this.tempText = this.add
      .text(panelX + panelW / 2, panelY + 258, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fbbf24',
        align: 'center',
      })
      .setOrigin(0.5);

    // On-screen directional gust pad (great for mobile & quick mouse play)
    const padCx = panelX + panelW / 2;
    const padCy = panelY + 356;
    const setPreview = (dir: Direction, hovered: boolean) => {
      if (hovered) {
        this.previewDir = dir;
      } else if (this.previewDir === dir) {
        this.previewDir = null;
      }
    };
    this.makeButton(
      padCx - 24,
      padCy - 56,
      48,
      40,
      '▲',
      0x4b3122,
      () => this.handleGust('up'),
      (h) => setPreview('up', h)
    );
    this.makeButton(
      padCx - 76,
      padCy - 10,
      48,
      40,
      '◀',
      0x4b3122,
      () => this.handleGust('left'),
      (h) => setPreview('left', h)
    );
    this.makeButton(
      padCx + 28,
      padCy - 10,
      48,
      40,
      '▶',
      0x4b3122,
      () => this.handleGust('right'),
      (h) => setPreview('right', h)
    );
    this.makeButton(
      padCx - 24,
      padCy + 36,
      48,
      40,
      '▼',
      0x4b3122,
      () => this.handleGust('down'),
      (h) => setPreview('down', h)
    );

    if (this.phase.alternateStart) {
      this.makeButton(
        panelX + 20,
        panelY + panelH - 48,
        panelW - 40,
        34,
        '⇄ Switch Start',
        0x5a3b26,
        () => {
          this.state = switchStartPoint(this.state);
          this.rigVisualPos = this.cellCenter(this.state.rigPos);
          soundFX.playUndo();
          this.refreshHUD();
        }
      );
    }

    // Bottom bar
    const botBar = this.add.graphics();
    botBar.fillStyle(0x261811, 0.96);
    botBar.lineStyle(1.5, 0x7c5938, 1);
    botBar.fillRect(0, height - 84, width, 84);
    botBar.lineBetween(0, height - 84, width, height - 84);

    this.statusText = this.add
      .text(24, height - 42, '', {
        fontSize: '13px',
        color: '#f2dec0',
        wordWrap: { width: width - 492 },
      })
      .setOrigin(0, 0.5);

    this.hintBtnText = this.makeButton(
      width - 454,
      height - 68,
      94,
      40,
      '💡 Hint',
      0x4f3b1e,
      () => this.toggleHint()
    );
    this.makeButton(width - 348, height - 68, 102, 40, '⏱ Wait 1s', 0x3b4252, () =>
      this.handleWait()
    );
    this.undoBtnText = this.makeButton(
      width - 234,
      height - 68,
      98,
      40,
      '↩ Undo',
      0x4b3122,
      () => this.handleUndo()
    );
    this.makeButton(width - 124, height - 68, 102, 40, '⟳ Restart', 0x6b2626, () =>
      this.scene.restart({ phaseId: this.phase.id })
    );

    const hintStyle = { fontSize: '10px', color: '#a88e6d' };
    this.add.text(width - 407, height - 15, '[I]', hintStyle).setOrigin(0.5);
    this.add.text(width - 297, height - 15, '[Space]', hintStyle).setOrigin(0.5);
    this.add.text(width - 185, height - 15, '[Z / Bksp]', hintStyle).setOrigin(0.5);
    this.add.text(width - 73, height - 15, '[R]', hintStyle).setOrigin(0.5);
  }

  private makeButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fillHex: number,
    onClick: () => void,
    onHover?: (hovered: boolean) => void
  ): Phaser.GameObjects.Text {
    const g = this.add.graphics();
    const draw = (hover: boolean) => {
      g.clear();
      g.fillStyle(
        hover
          ? Phaser.Display.Color.IntegerToColor(fillHex).lighten(16).color
          : fillHex,
        1
      );
      g.lineStyle(1.5, hover ? 0xeab308 : 0x8a6440, 1);
      g.fillRoundedRect(x, y, w, h, 8);
      g.strokeRoundedRect(x, y, w, h, 8);
    };
    draw(false);

    const txt = this.add
      .text(x + w / 2, y + h / 2, label, {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f6ebd8',
      })
      .setOrigin(0.5);

    const zone = this.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => {
      draw(true);
      onHover?.(true);
    });
    zone.on('pointerout', () => {
      draw(false);
      onHover?.(false);
    });
    zone.on('pointerdown', onClick);
    return txt;
  }

  private drawStaticBoard(): void {
    const g = this.boardGraphics;
    g.clear();

    const boardW = this.phase.cols * this.cellSize;
    const boardH = this.phase.rows * this.cellSize;
    const pad = 16;

    // Wooden desk border + parchment sheet
    g.fillStyle(0x4b3222, 1);
    g.lineStyle(3, 0x8a6440, 1);
    g.fillRoundedRect(
      this.gridOriginX - pad,
      this.gridOriginY - pad,
      boardW + pad * 2,
      boardH + pad * 2,
      12
    );
    g.strokeRoundedRect(
      this.gridOriginX - pad,
      this.gridOriginY - pad,
      boardW + pad * 2,
      boardH + pad * 2,
      12
    );

    // Cream & tan parchment cells
    for (let cy = 0; cy < this.phase.rows; cy++) {
      for (let cx = 0; cx < this.phase.cols; cx++) {
        const px = this.gridOriginX + cx * this.cellSize;
        const py = this.gridOriginY + cy * this.cellSize;
        const isWall = this.phase.walls.some((w) => w.x === cx && w.y === cy);

        if (isWall) {
          g.fillStyle(0x523928, 1);
          g.fillRect(px + 1, py + 1, this.cellSize - 2, this.cellSize - 2);
          g.lineStyle(2, 0x2b1b12, 0.9);
          g.strokeRect(px + 4, py + 4, this.cellSize - 8, this.cellSize - 8);
          g.lineBetween(
            px + 6,
            py + 6,
            px + this.cellSize - 6,
            py + this.cellSize - 6
          );
        } else {
          const tint = (cx + cy) % 2 === 0 ? 0xf5e8cf : 0xecdbb9;
          g.fillStyle(tint, 1);
          g.fillRect(px + 1, py + 1, this.cellSize - 2, this.cellSize - 2);
        }
      }
    }

    // Subtle ruled calligraphy grid lines
    g.lineStyle(1, 0xc7af89, 0.8);
    for (let x = 0; x <= this.phase.cols; x++) {
      const sx = this.gridOriginX + x * this.cellSize;
      g.lineBetween(sx, this.gridOriginY, sx, this.gridOriginY + boardH);
    }
    for (let y = 0; y <= this.phase.rows; y++) {
      const sy = this.gridOriginY + y * this.cellSize;
      g.lineBetween(this.gridOriginX, sy, this.gridOriginX + boardW, sy);
    }
  }

  private createPostLabels(): void {
    this.postLabels.forEach((l) => l.destroy());
    this.postLabels = this.state.posts.map((post) => {
      const c = this.cellCenter(post);
      return this.add
        .text(c.x, c.y, String(post.remainingWraps), {
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#fff8eb',
        })
        .setOrigin(0.5)
        .setDepth(15);
    });
  }

  private setupInputs(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.state.status !== 'playing') return;
      if (pointer.x > this.scale.width - 220) return;
      if (pointer.y < 88 || pointer.y > this.scale.height - 86) return;

      // Allow clicking alternate start point before first gust
      if (this.phase.alternateStart && this.state.history.length === 0) {
        const altCenter = this.cellCenter(
          this.state.activeStartIndex === 0
            ? this.phase.alternateStart
            : this.phase.start
        );
        if (
          Phaser.Math.Distance.Between(
            pointer.x,
            pointer.y,
            altCenter.x,
            altCenter.y
          ) <
          this.cellSize * 0.45
        ) {
          this.state = switchStartPoint(this.state);
          this.rigVisualPos = this.cellCenter(this.state.rigPos);
          soundFX.playUndo();
          this.refreshHUD();
          return;
        }
      }

      this.swipeStart = { x: pointer.x, y: pointer.y };
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!this.swipeStart || this.state.status !== 'playing') {
        this.swipeStart = null;
        return;
      }
      const dx = pointer.x - this.swipeStart.x;
      const dy = pointer.y - this.swipeStart.y;
      this.swipeStart = null;

      // Dead-zone on swipes to prevent misfires
      if (Math.hypot(dx, dy) < 28) return;

      const dir: Direction =
        Math.abs(dx) >= Math.abs(dy)
          ? dx > 0
            ? 'right'
            : 'left'
          : dy > 0
            ? 'down'
            : 'up';
      this.handleGust(dir);
    });

    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (this.guideModal) {
        if (
          event.key === 'h' ||
          event.key === 'H' ||
          event.key === '?' ||
          event.key === 'Escape'
        ) {
          this.toggleFieldGuide();
        }
        return;
      }

      if (event.key === 'h' || event.key === 'H' || event.key === '?') {
        this.toggleFieldGuide();
        return;
      }

      if (this.state.status !== 'playing') {
        if (event.key === 'r' || event.key === 'R') {
          this.scene.restart({ phaseId: this.phase.id });
        } else if (event.key === 'Escape') {
          this.scene.start('TitleScene', { studio: this.phase.level });
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (this.state.status === 'won' && this.phase.id < PHASES.length) {
            this.scene.restart({ phaseId: this.phase.id + 1 });
          } else {
            this.scene.restart({ phaseId: this.phase.id });
          }
        } else if (
          this.state.status === 'lost' &&
          (event.key === 'z' || event.key === 'Z' || event.key === 'Backspace')
        ) {
          this.handleUndo();
        }
        return;
      }

      const dirFromKey = (key: string): Direction | null => {
        switch (key) {
          case 'ArrowUp':
          case 'w':
          case 'W':
            return 'up';
          case 'ArrowRight':
          case 'd':
          case 'D':
            return 'right';
          case 'ArrowDown':
          case 's':
          case 'S':
            return 'down';
          case 'ArrowLeft':
          case 'a':
          case 'A':
            return 'left';
          default:
            return null;
        }
      };

      const gustDir = dirFromKey(event.key);
      if (gustDir) {
        if (event.shiftKey) {
          this.previewDir = gustDir;
        } else {
          this.handleGust(gustDir);
        }
        return;
      }

      switch (event.key) {
        case ' ':
          event.preventDefault();
          this.handleWait();
          break;
        case 'z':
        case 'Z':
        case 'Backspace':
          this.handleUndo();
          break;
        case 'r':
        case 'R':
          this.scene.restart({ phaseId: this.phase.id });
          break;
        case 'm':
        case 'M': {
          const muted = soundFX.toggleMute();
          this.muteBtnText.setText(muted ? '🔇 Muted' : '🔊 Sound');
          break;
        }
        case 'i':
        case 'I':
          this.toggleHint();
          break;
        case 'g':
        case 'G':
          this.toggleGridCoords();
          break;
        case 'h':
        case 'H':
          this.toggleControlsHelp();
          break;
        case 'p':
        case 'P':
          this.togglePause();
          break;
        case '[': {
          const idx = PHASES.findIndex((p) => p.id === this.phase.id);
          if (idx > 0) {
            this.scene.restart({ phaseId: PHASES[idx - 1].id });
          }
          break;
        }
        case ']': {
          const idx = PHASES.findIndex((p) => p.id === this.phase.id);
          if (idx >= 0 && idx < PHASES.length - 1) {
            this.scene.restart({ phaseId: PHASES[idx + 1].id });
          }
          break;
        }
        case 'Escape':
          this.scene.start('TitleScene', { studio: this.phase.level });
          break;
        case 'Tab':
          event.preventDefault();
          if (this.phase.alternateStart && this.state.history.length === 0) {
            this.state = switchStartPoint(this.state);
            this.rigVisualPos = this.cellCenter(this.state.rigPos);
            soundFX.playUndo();
            this.refreshHUD();
          }
          break;
      }
    });

    this.input.keyboard?.on('keyup', (event: KeyboardEvent) => {
      if (event.key === 'Shift') {
        this.previewDir = null;
      }
    });
  }

  private handleGust(dir: Direction): void {
    if (this.state.status !== 'playing') return;
    const prevRig = { ...this.state.rigPos };
    const outcome = applyGust(this.state, dir);
    this.state = outcome.state;

    if (outcome.moved || outcome.wrapped) {
      this.lastGustDir = dir;
      this.compassPulse = 1;
    }

    if (outcome.moved) {
      soundFX.playGustWhoosh(outcome.cellsMoved);
      this.windStreaks.push({
        points: [prevRig, ...outcome.pathSteps].map((p) => this.cellCenter(p)),
        life: 0.42,
        maxLife: 0.42,
      });
    }
    if (outcome.absorbedBlot) {
      soundFX.playBlotterAbsorb();
      this.spawnBurst(
        this.cellCenter(this.state.rigPos),
        [0x22c55e, 0x4ade80, 0x1b1210],
        12,
        85,
        'circle',
        0.5
      );
    }
    if (outcome.wrapped) {
      const fxPos = this.cellCenter(outcome.targetPost ?? this.state.rigPos);
      if (outcome.wrapResult === 'success') {
        soundFX.playThreadWrap();
        const finishedPost = outcome.targetPost
          ? this.state.posts.some(
              (p) =>
                p.x === outcome.targetPost!.x &&
                p.y === outcome.targetPost!.y &&
                p.remainingWraps === 0
            )
          : false;
        this.spawnBurst(
          fxPos,
          [0xfef08a, 0xf59e0b, 0xd93829],
          finishedPost ? 18 : 11,
          finishedPost ? 115 : 85,
          'stroke',
          0.48
        );
      } else if (
        outcome.wrapResult === 'slip-loose' ||
        outcome.wrapResult === 'slip-tight'
      ) {
        soundFX.playSlip();
        this.spawnBurst(
          fxPos,
          outcome.wrapResult === 'slip-loose'
            ? [0x60a5fa, 0x93c5fd]
            : [0xfbbf24, 0xf97316],
          8,
          65,
          'stroke',
          0.36
        );
      } else if (outcome.wrapResult === 'snap') {
        soundFX.playSnap();
        this.snapShakeTimer = 0.25;
        this.spawnBurst(
          fxPos,
          [0xef4444, 0xf97316, 0xfef3c7],
          16,
          130,
          'stroke',
          0.52
        );
      }
    }

    if (this.state.status === 'won') {
      const stars = calculateStars(this.state.spool, this.phase.spool);
      const prevBestSpool = this.bestRecord?.bestSpoolLeft ?? -1;
      const isNewBest = this.state.spool > prevBestSpool;
      const steps = this.state.history.length;
      const elapsedSec = Number((this.state.tick / TICKS_PER_SEC).toFixed(1));
      const updated = savePhaseWin(
        this.phase.id,
        stars,
        this.state.spool,
        steps,
        elapsedSec
      );
      this.bestRecord = updated[this.phase.id];
      soundFX.playSeamSweepWin();
      for (const post of this.state.posts) {
        this.spawnBurst(
          this.cellCenter(post),
          [0xfef08a, 0xeab308, 0xd93829],
          10,
          100,
          'stroke',
          0.65
        );
      }
      this.showEndModal(true, stars, isNewBest);
    } else if (this.state.status === 'lost') {
      soundFX.playSnap();
      this.showEndModal(false);
    }

    this.refreshHUD();
  }

  private toggleHint(): void {
    this.showHint = !this.showHint;
    this.hintBtnText.setText(this.showHint ? '💡 Hide' : '💡 Hint');
    this.refreshStatusLine();
  }

  private toggleGridCoords(): void {
    this.showGridCoords = !this.showGridCoords;
    if (this.gridCoordsContainer) {
      this.gridCoordsContainer.destroy();
      this.gridCoordsContainer = null;
    }
    if (!this.showGridCoords) return;

    const container = this.add.container(0, 0).setDepth(15);
    const style = {
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#a88e6d',
    };
    for (let x = 0; x < this.phase.cols; x++) {
      const colLabel = String.fromCharCode(65 + x);
      const cx = this.gridOriginX + x * this.cellSize + this.cellSize / 2;
      container.add(
        this.add.text(cx, this.gridOriginY - 10, colLabel, style).setOrigin(0.5)
      );
    }
    for (let y = 0; y < this.phase.rows; y++) {
      const cy = this.gridOriginY + y * this.cellSize + this.cellSize / 2;
      container.add(
        this.add
          .text(this.gridOriginX - 10, cy, String(y + 1), style)
          .setOrigin(0.5)
      );
    }
    this.gridCoordsContainer = container;
  }

  private toggleControlsHelp(): void {
    this.showControlsHelp = !this.showControlsHelp;
    if (this.controlsHelpContainer) {
      this.controlsHelpContainer.destroy();
      this.controlsHelpContainer = null;
    }
    if (!this.showControlsHelp) return;

    const { width, height } = this.scale;
    const boxW = 360;
    const boxH = 230;
    const bx = width / 2 - boxW / 2;
    const by = height / 2 - boxH / 2;

    const container = this.add.container(0, 0).setDepth(30);
    const bg = this.add.graphics();
    bg.fillStyle(0x1f140e, 0.94);
    bg.lineStyle(2, 0xd9b98c, 1);
    bg.fillRoundedRect(bx, by, boxW, boxH, 12);
    bg.strokeRoundedRect(bx, by, boxW, boxH, 12);
    container.add(bg);

    container.add(
      this.add
        .text(width / 2, by + 22, 'KEYBOARD SHORTCUTS', {
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fde68a',
        })
        .setOrigin(0.5)
    );

    const shortcuts = [
      'WASD / Arrows  — Gust direction',
      'Z / Backspace  — Undo step',
      'R              — Restart phase',
      'M              — Mute / Unmute sound',
      'I              — Toggle hint',
      'G              — Toggle grid coordinates',
      '[ / ]          — Previous / Next phase',
      'P              — Pause / Resume',
      'Tab            — Switch start (Phase 18)',
      'H / Esc        — Close this / Back to menu',
    ].join('\n');

    container.add(
      this.add
        .text(bx + 24, by + 48, shortcuts, {
          fontSize: '12px',
          color: '#f2dec0',
          lineSpacing: 5,
        })
        .setOrigin(0, 0)
    );

    this.controlsHelpContainer = container;
  }

  private togglePause(): void {
    this.isPaused = !this.isPaused;
    if (this.pauseOverlay) {
      this.pauseOverlay.destroy();
      this.pauseOverlay = null;
    }
    if (!this.isPaused) return;

    const { width, height } = this.scale;
    const container = this.add.container(0, 0).setDepth(28);
    const bg = this.add.graphics();
    bg.fillStyle(0x1f140e, 0.72);
    bg.fillRect(0, 0, width, height);
    container.add(bg);

    container.add(
      this.add
        .text(width / 2, height / 2 - 12, 'PAUSED', {
          fontSize: '28px',
          fontStyle: 'bold',
          color: '#fde68a',
        })
        .setOrigin(0.5)
    );
    container.add(
      this.add
        .text(width / 2, height / 2 + 20, 'Press P to resume  ·  H for shortcuts', {
          fontSize: '13px',
          color: '#f2dec0',
        })
        .setOrigin(0.5)
    );

    this.pauseOverlay = container;
  }

  private refreshStatusLine(): void {
    if (this.showHint) {
      const coaching = getContextualCoaching(this.state);
      const lines = [`💡 ${this.phase.hint}`];
      if (coaching) lines.push(coaching);
      this.statusText.setText(lines.join('\n'));
      this.statusText.setColor('#fde68a');
    } else {
      this.statusText.setText(this.state.lastMessage);
      this.statusText.setColor('#f2dec0');
    }
  }

  private toggleFieldGuide(): void {
    if (this.guideModal) {
      this.guideModal.destroy(true);
      this.guideModal = null;
    } else {
      this.previewDir = null;
      this.guideModal = createFieldGuideModal(this, () => {
        this.guideModal?.destroy(true);
        this.guideModal = null;
      });
    }
  }

  private handleWait(): void {
    if (this.state.status !== 'playing') return;
    this.state = waitStep(this.state, 1);
    if (this.state.status === 'lost') {
      soundFX.playSnap();
      this.spawnInkLossBursts();
      this.showEndModal(false);
    } else {
      soundFX.playGustWhoosh(1);
    }
    this.refreshHUD();
  }

  private spawnInkLossBursts(): void {
    for (const post of this.state.posts) {
      if (post.remainingWraps > 0) {
        this.spawnBurst(
          this.cellCenter(post),
          [0x1b1210, 0x2d1f1b, 0x991b1b],
          10,
          75,
          'circle',
          0.55
        );
      }
    }
  }

  private handleUndo(): void {
    if (this.state.history.length === 0) return;
    this.state = undoGust(this.state);
    this.modalContainer.removeAll(true);
    soundFX.playUndo();
    this.refreshHUD();
  }

  public update(_time: number, delta: number): void {
    const dtSec = delta / 1000;
    this.animClock += dtSec;

    if (this.snapShakeTimer > 0) {
      this.snapShakeTimer = Math.max(0, this.snapShakeTimer - dtSec);
    }
    if (this.compassPulse > 0) {
      this.compassPulse = Math.max(0, this.compassPulse - dtSec * 2.5);
    }
    for (let i = this.windStreaks.length - 1; i >= 0; i--) {
      this.windStreaks[i].life -= dtSec;
      if (this.windStreaks[i].life <= 0) {
        this.windStreaks.splice(i, 1);
      }
    }

    // Fixed-step 60 TPS update loop for deterministic temperature & ink spread
    if (this.state.status === 'playing' && !this.guideModal && !this.isPaused) {
      this.tickAccumulatorMs += Math.min(delta, 100);
      const tickMs = 1000 / TICKS_PER_SEC;
      let ticksToRun = 0;
      while (this.tickAccumulatorMs >= tickMs) {
        this.tickAccumulatorMs -= tickMs;
        ticksToRun++;
      }
      if (ticksToRun > 0) {
        const prevMode = getTempPhaseInfo(this.phase, this.state.tick).mode;
        this.state = advanceTicks(this.state, ticksToRun);
        if (this.state.status === 'lost') {
          soundFX.playSnap();
          this.spawnInkLossBursts();
          this.showEndModal(false);
        } else {
          const nextMode = getTempPhaseInfo(this.phase, this.state.tick).mode;
          if (prevMode !== nextMode) {
            if (nextMode === 'warm' || nextMode === 'cool') {
              soundFX.playTempShift(nextMode);
            }
            this.refreshHUD();
          }
          const imminentNow = getImminentBlotCells(
            this.phase,
            this.state.tick,
            this.state.absorbedBlotIndices
          ).length;
          if (imminentNow > this.prevImminentCount) {
            soundFX.playInkWarning();
          }
          this.prevImminentCount = imminentNow;
        }
      }
    }

    this.updateParticles(dtSec);
    this.drawDynamicScene();
    this.refreshTelemetry();
  }

  private refreshHUD(): void {
    const ratioPct = Math.round((this.state.spool / this.phase.spool) * 100);
    this.spoolText.setText(
      `Spool: ${this.state.spool}/${this.phase.spool} (${ratioPct}%)`
    );
    this.spoolText.setColor(
      ratioPct > 25 ? '#4ade80' : ratioPct >= 15 ? '#fbbf24' : '#f87171'
    );

    const targets = getStarSpoolTargets(this.phase.spool);
    const bestPart =
      this.bestRecord && this.bestRecord.bestStars > 0
        ? ` · Best: ${this.bestRecord.bestSpoolLeft}`
        : '';
    this.targetsText.setText(
      `3★ ≥ ${targets.threeStar} · 2★ ≥ ${targets.twoStar}${bestPart}`
    );
    this.targetsText.setColor(
      this.state.spool >= targets.threeStar
        ? '#eab308'
        : this.state.spool >= targets.twoStar
          ? '#fbbf24'
          : '#9ca3af'
    );

    this.snapsText.setText(
      `Snaps: ${this.state.snaps}/${this.state.maxSnaps}`
    );
    const steps = this.state.history.length;
    this.undoBtnText.setText(steps > 0 ? `↩ Undo (${steps})` : '↩ Undo');
    this.undoBtnText.setColor(steps > 0 ? '#f6ebd8' : '#9c856b');
    this.refreshStatusLine();

    this.state.posts.forEach((p, idx) => {
      const lbl = this.postLabels[idx];
      if (!lbl) return;
      if (p.remainingWraps === 0) {
        lbl.setText('✓');
        lbl.setColor('#fef08a');
      } else {
        lbl.setText(String(p.remainingWraps));
        lbl.setColor('#fff8eb');
      }
    });
  }

  private refreshTelemetry(): void {
    const steps = this.state.history.length;
    const elapsedSec = this.state.tick / TICKS_PER_SEC;
    this.movesText.setText(
      `Steps: ${steps} · Undo: ${steps} · Time: ${formatDurationSec(elapsedSec)}`
    );
    if (this.showHint) {
      this.refreshStatusLine();
    }

    const t = this.state.tension;
    const inGreen = t >= GREEN_MIN && t <= GREEN_MAX;
    this.tensionText.setText(`Tension: ${Math.round(t)} / 100`);
    this.tensionText.setColor(
      t > 90
        ? '#f87171'
        : inGreen
          ? '#4ade80'
          : t > GREEN_MAX
            ? '#fb923c'
            : '#60a5fa'
    );

    const temp = getTempPhaseInfo(this.phase, this.state.tick);
    if (temp.mode === 'warm') {
      this.tempText.setText(
        `☀ WARM (-4/s)\n${temp.secondsLeft.toFixed(1)}s left`
      );
      this.tempText.setColor('#fbbf24');
    } else if (temp.mode === 'cool') {
      this.tempText.setText(
        `❄ COOL (+2/s)\n${temp.secondsLeft.toFixed(1)}s left`
      );
      this.tempText.setColor('#38bdf8');
    } else {
      this.tempText.setText('⚖ STEADY ROOM\n(Auto-balances)');
      this.tempText.setColor('#d9b98c');
    }

    // Draw vertical tension gauge on the right panel
    const { width } = this.scale;
    const barX = width - 134;
    const barY = 140;
    const barW = 40;
    const barH = 152;
    const mg = this.meterGraphics;
    mg.clear();

    mg.fillStyle(0x1b110c, 1);
    mg.lineStyle(2, 0x7c5938, 1);
    mg.fillRoundedRect(barX, barY, barW, barH, 6);
    mg.strokeRoundedRect(barX, barY, barW, barH, 6);

    // Green band (30..80) with subtle safe-zone glow when active
    const greenTop = barY + barH * (1 - GREEN_MAX / 100);
    const greenBot = barY + barH * (1 - GREEN_MIN / 100);
    const greenAlpha = inGreen
      ? 0.36 + 0.08 * Math.sin(this.animClock * 4)
      : 0.22;
    mg.fillStyle(0x22c55e, greenAlpha);
    mg.fillRect(barX + 2, greenTop, barW - 4, greenBot - greenTop);
    mg.lineStyle(inGreen ? 1.8 : 1, 0x4ade80, inGreen ? 0.95 : 0.75);
    mg.lineBetween(barX - 2, greenTop, barX + barW + 2, greenTop);
    mg.lineBetween(barX - 2, greenBot, barX + barW + 2, greenBot);

    // 90+ danger line (wrapping above 90 pushes > 100 and snaps!)
    const snapWarnY = barY + barH * 0.1;
    mg.lineStyle(1, 0xf87171, 0.7);
    mg.lineBetween(barX + 2, snapWarnY, barX + barW - 2, snapWarnY);

    // Current tension marker (pulses when near snap > 85)
    const markerY = barY + barH * (1 - Math.min(100, Math.max(0, t)) / 100);
    const pulseAlpha =
      t > 85 ? 0.65 + 0.35 * Math.sin(this.animClock * 16) : 1;
    const fillColor =
      t > 85 ? 0xef4444 : inGreen ? 0x4ade80 : t > GREEN_MAX ? 0xf59e0b : 0x38bdf8;
    mg.fillStyle(fillColor, pulseAlpha);
    mg.fillRect(barX + 4, markerY - 4, barW - 8, 8);

    // Scriptorium Compass Rose in D-pad center
    this.drawCompassRose(mg, width - 114, 468);
  }

  private drawCompassRose(
    mg: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number
  ): void {
    const r = 15;
    mg.fillStyle(0x1b110c, 0.9);
    mg.lineStyle(1.5, 0x8a6440, 0.85);
    mg.fillCircle(cx, cy, r);
    mg.strokeCircle(cx, cy, r);

    // Cardinal tick marks
    mg.lineStyle(1, 0xa88e6d, 0.55);
    mg.lineBetween(cx, cy - r + 2, cx, cy - r + 5);
    mg.lineBetween(cx, cy + r - 2, cx, cy + r - 5);
    mg.lineBetween(cx - r + 2, cy, cx - r + 5, cy);
    mg.lineBetween(cx + r - 2, cy, cx + r - 5, cy);

    const activeDir = this.previewDir ?? this.lastGustDir;
    if (!activeDir) {
      mg.fillStyle(0x8a6440, 0.7);
      mg.fillCircle(cx, cy, 2.5);
      return;
    }

    const d = dirDelta(activeDir);
    const angle = Math.atan2(d.y, d.x);
    const tip = 11 + this.compassPulse * 2;
    const base = 5;
    const needleColor = this.previewDir
      ? 0x4ade80
      : this.compassPulse > 0
        ? 0xfef08a
        : 0xeab308;

    mg.fillStyle(needleColor, 0.95);
    mg.fillTriangle(
      cx + Math.cos(angle) * tip,
      cy + Math.sin(angle) * tip,
      cx + Math.cos(angle + 2.3) * base,
      cy + Math.sin(angle + 2.3) * base,
      cx + Math.cos(angle - 2.3) * base,
      cy + Math.sin(angle - 2.3) * base
    );
    mg.fillStyle(0x7c5938, 0.85);
    mg.fillCircle(cx, cy, 2.2);
  }

  private drawDynamicScene(): void {
    const { width, height } = this.scale;
    const shakeX =
      this.snapShakeTimer > 0 ? Math.sin(this.animClock * 70) * 5 : 0;
    this.boardGraphics.setPosition(shakeX, 0);
    this.dynamicGraphics.setPosition(shakeX, 0);

    // Background
    this.bgGraphics.clear();
    this.bgGraphics.fillGradientStyle(0x221610, 0x221610, 0x332117, 0x291a12, 1);
    this.bgGraphics.fillRect(0, 0, width, height);

    // Warm / Cool ambient screen tint
    const temp = getTempPhaseInfo(this.phase, this.state.tick);
    this.tintOverlay.clear();
    if (temp.mode === 'warm') {
      this.tintOverlay.fillStyle(0xf59e0b, 0.06);
      this.tintOverlay.fillRect(0, 86, width, height - 170);
    } else if (temp.mode === 'cool') {
      this.tintOverlay.fillStyle(0x38bdf8, 0.07);
      this.tintOverlay.fillRect(0, 86, width, height - 170);
    }

    const dg = this.dynamicGraphics;
    dg.clear();

    // 1. Blotter pads (soft green absorbent felt)
    this.phase.blotterPads.forEach((pad, idx) => {
      const used = this.state.usedPadIndices.includes(idx);
      const px = this.gridOriginX + pad.x * this.cellSize;
      const py = this.gridOriginY + pad.y * this.cellSize;
      dg.fillStyle(used ? 0x475569 : 0x16a34a, used ? 0.35 : 0.3);
      dg.lineStyle(2, used ? 0x64748b : 0x22c55e, 0.9);
      dg.fillRoundedRect(
        px + 6,
        py + 6,
        this.cellSize - 12,
        this.cellSize - 12,
        8
      );
      dg.strokeRoundedRect(
        px + 6,
        py + 6,
        this.cellSize - 12,
        this.cellSize - 12,
        8
      );
    });

    // 2. One-way gust redirect tiles
    for (const ow of this.phase.oneWayTiles) {
      const c = this.cellCenter(ow);
      const d = dirDelta(ow.dir);
      dg.fillStyle(0x0284c7, 0.2);
      dg.fillCircle(c.x, c.y, this.cellSize * 0.34);
      const angle = Math.atan2(d.y, d.x);
      const s = 10;
      dg.fillStyle(0x0369a1, 0.9);
      dg.fillTriangle(
        c.x + Math.cos(angle) * s,
        c.y + Math.sin(angle) * s,
        c.x + Math.cos(angle + 2.35) * s,
        c.y + Math.sin(angle + 2.35) * s,
        c.x + Math.cos(angle - 2.35) * s,
        c.y + Math.sin(angle - 2.35) * s
      );
    }

    // 3. Alternate start marker (when Phase 18 has two starts)
    if (this.phase.alternateStart && this.state.history.length === 0) {
      const altPos =
        this.state.activeStartIndex === 0
          ? this.phase.alternateStart
          : this.phase.start;
      const ac = this.cellCenter(altPos);
      dg.lineStyle(2, 0xd97706, 0.8);
      dg.strokeCircle(ac.x, ac.y, this.cellSize * 0.28);
    }

    // 4. Imminent blot warning (flashes 1 second before ink reaches cell!)
    const imminent = getImminentBlotCells(
      this.phase,
      this.state.tick,
      this.state.absorbedBlotIndices
    );
    const flashAlpha = 0.25 + 0.3 * Math.abs(Math.sin(this.animClock * 10));
    for (const imp of imminent) {
      const px = this.gridOriginX + imp.x * this.cellSize;
      const py = this.gridOriginY + imp.y * this.cellSize;
      dg.fillStyle(0xef4444, flashAlpha);
      dg.lineStyle(2, 0xdc2626, 0.9);
      dg.fillRect(px + 4, py + 4, this.cellSize - 8, this.cellSize - 8);
      dg.strokeRect(px + 4, py + 4, this.cellSize - 8, this.cellSize - 8);
    }

    // 5. Active feathered ink blots
    const activeBlots = getActiveBlotCells(
      this.phase,
      this.state.tick,
      this.state.absorbedBlotIndices
    );
    const ripple = Math.sin(this.animClock * 3) * 2;
    for (const b of activeBlots) {
      const c = this.cellCenter(b);
      dg.fillStyle(0x1b1210, 0.92);
      dg.fillCircle(c.x, c.y, this.cellSize * 0.42 + ripple * 0.4);
      dg.fillStyle(0x2d1f1b, 0.65);
      dg.fillCircle(c.x - 5, c.y - 4, this.cellSize * 0.22);
    }

    // 5.5 Fleeting parchment wind streaks from recent gusts
    for (const streak of this.windStreaks) {
      if (streak.points.length < 2) continue;
      const alpha = Math.max(0, streak.life / streak.maxLife);
      for (const offset of [-6, 0, 6]) {
        dg.lineStyle(
          offset === 0 ? 3 : 1.5,
          offset === 0 ? 0xfef3c7 : 0xd97706,
          alpha * (offset === 0 ? 0.55 : 0.32)
        );
        dg.beginPath();
        dg.moveTo(streak.points[0].x + offset * 0.5, streak.points[0].y + offset * 0.5);
        for (let i = 1; i < streak.points.length; i++) {
          dg.lineTo(
            streak.points[i].x + offset * 0.5,
            streak.points[i].y + offset * 0.5
          );
        }
        dg.strokePath();
      }
    }

    // 6. Stitched seam trail (vermilion while active, gold when all complete)
    const seamColor = this.state.status === 'won' ? 0xeab308 : 0xd93829;
    if (this.state.seamTrail.length >= 2) {
      dg.lineStyle(4, seamColor, 0.88);
      dg.beginPath();
      const first = this.cellCenter(this.state.seamTrail[0]);
      dg.moveTo(first.x, first.y);
      for (let i = 1; i < this.state.seamTrail.length; i++) {
        const pt = this.cellCenter(this.state.seamTrail[i]);
        dg.lineTo(pt.x, pt.y);
      }
      dg.strokePath();
    }

    // Live thread from last seam point to bobbin rig (sags when loose < 30!)
    const targetRig = this.cellCenter(this.state.rigPos);
    this.rigVisualPos.x = Phaser.Math.Linear(
      this.rigVisualPos.x,
      targetRig.x,
      0.38
    );
    this.rigVisualPos.y = Phaser.Math.Linear(
      this.rigVisualPos.y,
      targetRig.y,
      0.38
    );

    const lastAnchor = this.cellCenter(
      this.state.seamTrail[this.state.seamTrail.length - 1]
    );
    const t = this.state.tension;
    const threadColor = t > 85 ? 0xef4444 : seamColor;
    dg.lineStyle(2.5, threadColor, 0.9);
    if (t < GREEN_MIN) {
      // Visible sag when thread is loose
      const midX = (lastAnchor.x + this.rigVisualPos.x) / 2;
      const midY = (lastAnchor.y + this.rigVisualPos.y) / 2 + 16;
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(lastAnchor.x, lastAnchor.y),
        new Phaser.Math.Vector2(midX, midY),
        new Phaser.Math.Vector2(this.rigVisualPos.x, this.rigVisualPos.y)
      );
      curve.draw(dg, 14);
    } else if (t > 85) {
      // Taut high-tension tremor warning near snap threshold
      const dx = this.rigVisualPos.x - lastAnchor.x;
      const dy = this.rigVisualPos.y - lastAnchor.y;
      const len = Math.hypot(dx, dy) || 1;
      const vib = Math.sin(this.animClock * 58) * (t > 90 ? 3.2 : 1.8);
      const midX = (lastAnchor.x + this.rigVisualPos.x) / 2 - (dy / len) * vib;
      const midY = (lastAnchor.y + this.rigVisualPos.y) / 2 + (dx / len) * vib;
      dg.lineBetween(lastAnchor.x, lastAnchor.y, midX, midY);
      dg.lineBetween(midX, midY, this.rigVisualPos.x, this.rigVisualPos.y);
      dg.lineStyle(2, 0xef4444, 0.45 + 0.35 * Math.sin(this.animClock * 16));
      dg.strokeCircle(
        this.rigVisualPos.x,
        this.rigVisualPos.y,
        this.cellSize * 0.36
      );
    } else {
      dg.lineBetween(
        lastAnchor.x,
        lastAnchor.y,
        this.rigVisualPos.x,
        this.rigVisualPos.y
      );
    }

    // 7. Wooden Posts & Wound Thread Coils
    this.drawWoodenPosts(dg);

    // 8. Brass Bobbin Rig
    const rr = this.cellSize * 0.28;
    dg.fillStyle(0xd97706, 1);
    dg.lineStyle(2.5, 0x451a03, 1);
    dg.fillCircle(this.rigVisualPos.x, this.rigVisualPos.y, rr);
    dg.strokeCircle(this.rigVisualPos.x, this.rigVisualPos.y, rr);
    dg.fillStyle(0xd93829, 1);
    dg.fillCircle(this.rigVisualPos.x, this.rigVisualPos.y, rr * 0.48);
    dg.fillStyle(0xfef3c7, 1);
    dg.fillCircle(this.rigVisualPos.x, this.rigVisualPos.y, 3);

    // 9. Gust Path & Wrap Outcome Preview
    this.drawGustPreview(dg);

    // 10. Calligraphic Sparks & Ink Splash Particles
    this.drawParticles(dg);
  }

  private drawWoodenPosts(dg: Phaser.GameObjects.Graphics): void {
    for (const post of this.state.posts) {
      const c = this.cellCenter(post);
      const done = post.remainingWraps === 0;
      const completed = Math.max(0, post.requiredWraps - post.remainingWraps);
      const r = this.cellSize * 0.34;

      // Wooden peg base
      dg.fillStyle(done ? 0xca8a04 : 0x5c3a21, 1);
      dg.lineStyle(2.5, done ? 0xfef08a : 0x2b180d, 1);
      dg.fillCircle(c.x, c.y, r);
      dg.strokeCircle(c.x, c.y, r);

      // Inner concentric thread coils for each completed wrap
      for (let i = 0; i < completed; i++) {
        const coilR = r * (0.68 + i * 0.11);
        dg.lineStyle(2, done ? 0xfef08a : 0xd93829, 0.92);
        dg.strokeCircle(c.x, c.y, Math.min(coilR, r - 1));
      }

      // Outer segmented wrap-progress collar
      const collarR = r + 4;
      const total = Math.max(1, post.requiredWraps);
      const segSpan = (Math.PI * 2) / total;
      const gap = total > 1 ? 0.22 : 0;

      for (let i = 0; i < total; i++) {
        const startAngle = -Math.PI / 2 + i * segSpan + gap / 2;
        const endAngle = -Math.PI / 2 + (i + 1) * segSpan - gap / 2;
        const isFilled = i < completed;
        dg.lineStyle(
          isFilled ? 3 : 2,
          done ? 0xfef08a : isFilled ? 0xd93829 : 0x8a6440,
          isFilled ? 0.95 : 0.45
        );
        dg.beginPath();
        dg.arc(c.x, c.y, collarR, startAngle, endAngle, false);
        dg.strokePath();
      }
    }
  }

  private spawnBurst(
    origin: Point,
    palette: number[],
    count: number,
    speed: number,
    kind: SparkParticle['kind'],
    maxLife = 0.45
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const mag = speed * (0.45 + Math.random() * 0.7);
      this.particles.push({
        x: origin.x,
        y: origin.y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        life: maxLife,
        maxLife,
        size: kind === 'stroke' ? 5 + Math.random() * 5 : 2.5 + Math.random() * 3,
        color: palette[i % palette.length],
        kind,
      });
    }
  }

  private updateParticles(dtSec: number): void {
    if (this.particles.length === 0) return;
    const drag = Math.pow(0.08, dtSec);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dtSec;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= drag;
      p.vy *= drag;
      if (p.kind === 'circle') {
        p.vy += 40 * dtSec;
      }
    }
  }

  private drawParticles(dg: Phaser.GameObjects.Graphics): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'circle') {
        dg.fillStyle(p.color, alpha * 0.9);
        dg.fillCircle(p.x, p.y, p.size * (0.5 + 0.5 * alpha));
      } else {
        const len = Math.hypot(p.vx, p.vy) || 1;
        const ux = (p.vx / len) * p.size;
        const uy = (p.vy / len) * p.size;
        dg.lineStyle(2.2, p.color, alpha);
        dg.lineBetween(p.x - ux * 0.4, p.y - uy * 0.4, p.x + ux, p.y + uy);
      }
    }
  }

  private drawDashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dashLen = 7,
    gapLen = 5
  ): void {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 1) return;
    const dx = (x2 - x1) / dist;
    const dy = (y2 - y1) / dist;
    let traveled = 0;
    while (traveled < dist) {
      const segEnd = Math.min(dist, traveled + dashLen);
      g.lineBetween(
        x1 + dx * traveled,
        y1 + dy * traveled,
        x1 + dx * segEnd,
        y1 + dy * segEnd
      );
      traveled = segEnd + gapLen;
    }
  }

  private drawGustPreview(dg: Phaser.GameObjects.Graphics): void {
    this.previewBadgeBg.clear();
    this.previewLabel.setVisible(false);

    if (!this.previewDir || this.state.status !== 'playing') return;

    const preview = previewGust(this.state, this.previewDir);
    const startC = this.cellCenter(this.state.rigPos);

    if (!preview.valid) {
      const d = dirDelta(this.previewDir);
      const bx = startC.x + d.x * this.cellSize * 0.42;
      const by = startC.y + d.y * this.cellSize * 0.42;
      dg.lineStyle(3, 0xef4444, 0.85);
      dg.lineBetween(bx - 5, by - 5, bx + 5, by + 5);
      dg.lineBetween(bx - 5, by + 5, bx + 5, by - 5);
      return;
    }

    let accent = 0xd97706;
    let badgeText = `-${preview.spoolCost} thread`;

    if (preview.willLose) {
      accent = 0xef4444;
      badgeText =
        preview.wrapResult === 'snap'
          ? `-${preview.spoolCost} · SNAP LOSS!`
          : `-${preview.spoolCost} · OUT OF THREAD`;
    } else if (preview.wrapResult === 'success') {
      accent = 0x16a34a;
      badgeText = `-${preview.spoolCost} · ✓ Wrap`;
    } else if (preview.wrapResult === 'snap') {
      accent = 0xef4444;
      badgeText = `-${preview.spoolCost} · ⚠ SNAP!`;
    } else if (preview.wrapResult === 'slip-loose') {
      accent = 0x2563eb;
      badgeText = `-${preview.spoolCost} · Slip (Loose)`;
    } else if (preview.wrapResult === 'slip-tight') {
      accent = 0xd97706;
      badgeText = `-${preview.spoolCost} · Slip (Tight)`;
    } else if (preview.wrapResult === 'already-done') {
      accent = 0x9ca3af;
      badgeText = 'Already wound';
    }

    if (preview.willAbsorbBlot) {
      badgeText += ' · Blotter!';
    }

    dg.lineStyle(2.5, accent, 0.85);
    for (let i = 0; i < preview.pathPoints.length - 1; i++) {
      const a = this.cellCenter(preview.pathPoints[i]);
      const b = this.cellCenter(preview.pathPoints[i + 1]);
      this.drawDashedLine(dg, a.x, a.y, b.x, b.y);
    }

    const endC = this.cellCenter(preview.endPos);
    if (preview.pathPoints.length > 1) {
      dg.lineStyle(2, accent, 0.85);
      dg.strokeCircle(endC.x, endC.y, this.cellSize * 0.28);
    }

    if (preview.targetPost) {
      const postC = this.cellCenter(preview.targetPost);
      dg.lineStyle(2.5, accent, 0.9);
      this.drawDashedLine(dg, endC.x, endC.y, postC.x, postC.y, 5, 4);
      dg.strokeCircle(postC.x, postC.y, this.cellSize * 0.42);
    }

    const boardRight = this.gridOriginX + this.phase.cols * this.cellSize;
    const labelY =
      endC.y - this.cellSize * 0.56 >= this.gridOriginY + 6
        ? endC.y - this.cellSize * 0.56
        : endC.y + this.cellSize * 0.56;
    const labelX = Phaser.Math.Clamp(
      endC.x,
      this.gridOriginX + 54,
      boardRight - 54
    );

    this.previewLabel.setText(badgeText);
    this.previewLabel.setPosition(labelX, labelY);
    this.previewLabel.setVisible(true);

    const padX = 8;
    const bw = Math.max(64, this.previewLabel.width + padX * 2);
    const bh = 20;
    this.previewBadgeBg.fillStyle(0x1f140e, 0.92);
    this.previewBadgeBg.lineStyle(1.5, accent, 1);
    this.previewBadgeBg.fillRoundedRect(
      labelX - bw / 2,
      labelY - bh / 2,
      bw,
      bh,
      6
    );
    this.previewBadgeBg.strokeRoundedRect(
      labelX - bw / 2,
      labelY - bh / 2,
      bw,
      bh,
      6
    );
  }

  private showEndModal(won: boolean, stars = 0, isNewBest = false): void {
    this.modalContainer.removeAll(true);
    const { width, height } = this.scale;

    const backdrop = this.add
      .rectangle(width / 2, height / 2, width, height, 0x140c08, 0.72)
      .setInteractive();

    const boxW = won ? 440 : 420;
    const boxH = won ? 356 : 260;
    const bx = (width - boxW) / 2;
    const by = (height - boxH) / 2;

    const box = this.add.graphics();
    box.fillStyle(0xf3e4c7, 1);
    box.lineStyle(3, won ? 0xca8a04 : 0xb91c1c, 1);
    box.fillRoundedRect(bx, by, boxW, boxH, 16);
    box.strokeRoundedRect(bx, by, boxW, boxH, 16);

    const head = this.add
      .text(
        width / 2,
        by + 38,
        won ? 'SEAM COMPLETED!' : 'PATTERN BROKEN',
        {
          fontSize: '25px',
          fontStyle: 'bold',
          color: won ? '#92400e' : '#991b1b',
        }
      )
      .setOrigin(0.5);

    const starLine = won
      ? [1, 2, 3].map((s) => (s <= stars ? '★' : '☆')).join(' ')
      : '✕ ✕ ✕';
    const starTxt = this.add
      .text(width / 2, by + 84, starLine, {
        fontSize: '34px',
        color: won ? '#d97706' : '#b91c1c',
      })
      .setOrigin(0.5);

    const pct = Math.round((this.state.spool / this.phase.spool) * 100);
    const targets = getStarSpoolTargets(this.phase.spool);
    const bestTag = isNewBest ? ' · NEW BEST!' : '';
    const steps = this.state.history.length;
    const elapsedStr = formatDurationSec(this.state.tick / TICKS_PER_SEC);
    const msg = won
      ? `Spool: ${this.state.spool}/${this.phase.spool} (${pct}%) · Steps: ${steps} · Time: ${elapsedStr}${bestTag}\n3★ ≥ ${targets.threeStar} thread · 2★ ≥ ${targets.twoStar} thread`
      : this.state.lastMessage;
    const body = this.add
      .text(width / 2, by + 136, msg, {
        fontSize: '14px',
        color: '#3e2719',
        align: 'center',
        wordWrap: { width: boxW - 44 },
      })
      .setOrigin(0.5);

    this.modalContainer.add([backdrop, box, head, starTxt, body]);

    if (won) {
      this.drawSeamKeepsake(width / 2, by + 206);
    }

    const btnY = won ? by + 276 : by + 190;
    const btnStartX = won ? bx + 36 : bx + 26;
    const addBtn = (
      x: number,
      w: number,
      label: string,
      color: number,
      cb: () => void
    ) => {
      const g = this.add.graphics();
      g.fillStyle(color, 1);
      g.lineStyle(1.5, 0x2b1b12, 1);
      g.fillRoundedRect(x, btnY, w, 42, 8);
      g.strokeRoundedRect(x, btnY, w, 42, 8);
      const t = this.add
        .text(x + w / 2, btnY + 21, label, {
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fff8eb',
        })
        .setOrigin(0.5);
      const z = this.add
        .zone(x + w / 2, btnY + 21, w, 42)
        .setInteractive({ useHandCursor: true });
      z.on('pointerdown', cb);
      this.modalContainer.add([g, t, z]);
    };

    const hasNext = won && this.phase.id < PHASES.length;
    if (hasNext) {
      addBtn(btnStartX, 112, 'Studios', 0x4b3122, () =>
        this.scene.start('TitleScene', { studio: this.phase.level })
      );
      addBtn(btnStartX + 124, 112, 'Replay', 0x7c5938, () =>
        this.scene.restart({ phaseId: this.phase.id })
      );
      addBtn(btnStartX + 248, 120, 'Next ▶', 0x15803d, () =>
        this.scene.restart({ phaseId: this.phase.id + 1 })
      );
    } else {
      addBtn(bx + boxW / 2 - 142, 130, 'Studios', 0x4b3122, () =>
        this.scene.start('TitleScene', { studio: this.phase.level })
      );
      addBtn(bx + boxW / 2 + 12, 130, won ? 'Replay' : 'Retry', 0xb91c1c, () =>
        this.scene.restart({ phaseId: this.phase.id })
      );
    }

    const modalHint = won
      ? hasNext
        ? '[Enter] Next · [R] Replay · [Esc] Studios'
        : '[Enter / R] Replay · [Esc] Studios'
      : '[Enter / R] Retry · [Z] Undo · [Esc] Studios';
    const hintTxt = this.add
      .text(width / 2, by + boxH - 12, modalHint, {
        fontSize: '10px',
        color: '#6b4b30',
      })
      .setOrigin(0.5);
    this.modalContainer.add(hintTxt);
  }

  private drawSeamKeepsake(cx: number, cy: number): void {
    const cardW = 248;
    const cardH = 82;
    const kx = cx - cardW / 2;
    const ky = cy - cardH / 2;

    const g = this.add.graphics();
    g.fillStyle(0xfaf0dc, 1);
    g.lineStyle(1.5, 0xb89b72, 1);
    g.fillRoundedRect(kx, ky, cardW, cardH, 8);
    g.strokeRoundedRect(kx, ky, cardW, cardH, 8);

    const padX = 16;
    const padTop = 10;
    const padBot = 22;
    const innerW = cardW - padX * 2;
    const innerH = cardH - padTop - padBot;
    const step = Math.min(
      innerW / Math.max(1, this.phase.cols),
      innerH / Math.max(1, this.phase.rows)
    );
    const ox = cx - (this.phase.cols * step) / 2;
    const oy = ky + padTop + (innerH - this.phase.rows * step) / 2;

    // Faint miniature grid
    g.lineStyle(1, 0xd8c3a0, 0.5);
    for (let x = 0; x <= this.phase.cols; x++) {
      const lx = ox + x * step;
      g.lineBetween(lx, oy, lx, oy + this.phase.rows * step);
    }
    for (let y = 0; y <= this.phase.rows; y++) {
      const ly = oy + y * step;
      g.lineBetween(ox, ly, ox + this.phase.cols * step, ly);
    }

    const ptCenter = (p: Point): Point => ({
      x: ox + (p.x + 0.5) * step,
      y: oy + (p.y + 0.5) * step,
    });

    // Stitched seam trail
    if (this.state.seamTrail.length >= 2) {
      g.lineStyle(2.5, 0xd93829, 0.95);
      g.beginPath();
      const first = ptCenter(this.state.seamTrail[0]);
      g.moveTo(first.x, first.y);
      for (let i = 1; i < this.state.seamTrail.length; i++) {
        const pt = ptCenter(this.state.seamTrail[i]);
        g.lineTo(pt.x, pt.y);
      }
      g.strokePath();
    }

    // Start & post pins
    const startPt = ptCenter(this.state.seamTrail[0] ?? this.phase.start);
    g.fillStyle(0x92400e, 1);
    g.fillCircle(startPt.x, startPt.y, 2.8);
    for (const post of this.phase.posts) {
      const pc = ptCenter(post);
      g.fillStyle(0xeab308, 1);
      g.lineStyle(1, 0x78350f, 1);
      g.fillCircle(pc.x, pc.y, 3.2);
      g.strokeCircle(pc.x, pc.y, 3.2);
    }

    const caption = this.add
      .text(cx, ky + cardH - 10, `Seam Keepsake: ${this.phase.seamPattern}`, {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#6b4b30',
      })
      .setOrigin(0.5);

    this.modalContainer.add([g, caption]);
  }
}
