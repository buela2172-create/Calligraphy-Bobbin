import Phaser from 'phaser';
import { soundFX } from '../audio/SoundFX';
import type { ProgressMap } from '../core/types';
import { PHASES, STUDIOS } from '../levels';
import {
  clearProgress,
  formatDurationSec,
  getCampaignSummary,
  getStudioStatus,
  loadProgress,
} from '../storage/progress';
import { createFieldGuideModal } from './fieldGuide';

export class TitleScene extends Phaser.Scene {
  private selectedStudio = 1;
  private selectedCardIdx = 0;
  private progress: ProgressMap = {};
  private tabsContainer!: Phaser.GameObjects.Container;
  private cardsContainer!: Phaser.GameObjects.Container;
  private muteLbl!: Phaser.GameObjects.Text;
  private guideModal: Phaser.GameObjects.Container | null = null;

  constructor() {
    super({ key: 'TitleScene' });
  }

  public init(data?: { studio?: number }): void {
    if (data?.studio && data.studio >= 1 && data.studio <= 5) {
      this.selectedStudio = data.studio;
    }
    this.selectedCardIdx = 0;
    this.guideModal = null;
  }

  public create(): void {
    this.progress = loadProgress();
    const { width, height } = this.scale;

    // Warm scriptorium wood & parchment backdrop
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x21150f, 0x21150f, 0x352319, 0x2a1b13, 1);
    bg.fillRect(0, 0, width, height);

    bg.fillStyle(0xf59e0b, 0.06);
    bg.fillCircle(width / 2, 220, 340);

    // Header
    this.add
      .text(width / 2, 38, 'CALLIGRAPHY BOBBIN', {
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#f4dfba',
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    this.add
      .text(
        width / 2,
        72,
        'G1057 · Wind-Driven Action Puzzle · 5 Studios, 20 Phases',
        {
          fontSize: '14px',
          color: '#d9b98c',
        }
      )
      .setOrigin(0.5);

    const summary = getCampaignSummary(this.progress, PHASES);
    this.add
      .text(
        width - 28,
        24,
        `★ ${summary.totalStars}/${summary.maxStars} · ${summary.clearedCount}/${summary.totalPhases} Phases`,
        {
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#eab308',
        }
      )
      .setOrigin(1, 0.5);

    const barW = 150;
    const barH = 10;
    const barX = width - 28 - barW;
    const barY = 40;
    const progG = this.add.graphics();
    progG.fillStyle(0x1b110c, 1);
    progG.lineStyle(1, 0x7c5938, 1);
    progG.fillRoundedRect(barX, barY, barW, barH, 5);
    progG.strokeRoundedRect(barX, barY, barW, barH, 5);
    if (summary.totalStars > 0) {
      const fillW = Math.max(
        6,
        Math.round((summary.totalStars / summary.maxStars) * (barW - 2))
      );
      progG.fillStyle(
        summary.totalStars === summary.maxStars ? 0xfef08a : 0xeab308,
        1
      );
      progG.fillRoundedRect(barX + 1, barY + 1, fillW, barH - 2, 4);
    }

    const pctLabel =
      summary.totalStars === summary.maxStars
        ? 'MASTER SCRIBE · 100%'
        : `Campaign ${summary.pct}%`;
    this.add
      .text(width - 28, 60, pctLabel, {
        fontSize: '11px',
        fontStyle: 'bold',
        color:
          summary.totalStars === summary.maxStars ? '#fef08a' : '#d9b98c',
      })
      .setOrigin(1, 0.5);

    this.addMuteButton();
    this.addGuideButton();
    if (summary.clearedCount > 0) {
      this.addResetButton();
    }

    this.tabsContainer = this.add.container(0, 0);
    this.cardsContainer = this.add.container(0, 0);

    this.renderStudioTabs();
    this.renderPhaseCards();
    this.setupKeyboard();

    // Rules summary strip
    const footer = this.add.graphics();
    footer.fillStyle(0x2d1e15, 0.94);
    footer.lineStyle(1.5, 0x7c5938, 0.9);
    footer.fillRoundedRect(36, height - 78, width - 72, 56, 10);
    footer.strokeRoundedRect(36, height - 78, width - 72, 56, 10);

    this.add
      .text(
        width / 2,
        height - 50,
        'Gust with Arrows/WASD or Swipe to glide until hitting a post, wall, or ink blot.\nWrap inside the 30–80 green tension band — watch Warm/Cool air and spreading ink!',
        {
          fontSize: '13px',
          color: '#e8d4b5',
          align: 'center',
          lineSpacing: 4,
        }
      )
      .setOrigin(0.5);
  }

  private makeHeaderButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fillHex: number,
    onClick: (lbl: Phaser.GameObjects.Text, redraw: (hex?: number) => void) => void
  ): Phaser.GameObjects.Text {
    const g = this.add.graphics();
    let baseHex = fillHex;
    const draw = (hover: boolean, overrideHex?: number) => {
      if (overrideHex !== undefined) baseHex = overrideHex;
      g.clear();
      g.fillStyle(
        hover
          ? Phaser.Display.Color.IntegerToColor(baseHex).lighten(14).color
          : baseHex,
        1
      );
      g.lineStyle(1.5, hover ? 0xeab308 : 0x7c5938, 1);
      g.fillRoundedRect(x, y, w, h, 8);
      g.strokeRoundedRect(x, y, w, h, 8);
    };
    draw(false);

    const lbl = this.add
      .text(x + w / 2, y + h / 2, label, {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#f6ebd8',
      })
      .setOrigin(0.5);

    const zone = this.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => draw(true));
    zone.on('pointerout', () => draw(false));
    zone.on('pointerdown', () =>
      onClick(lbl, (hex) => draw(false, hex))
    );
    return lbl;
  }

  private addMuteButton(): void {
    this.muteLbl = this.makeHeaderButton(
      28,
      21,
      96,
      34,
      soundFX.isMuted() ? '🔇 Muted' : '🔊 Sound',
      0x3f291c,
      (lbl) => {
        const muted = soundFX.toggleMute();
        lbl.setText(muted ? '🔇 Muted' : '🔊 Sound');
      }
    );
  }

  private addGuideButton(): void {
    this.makeHeaderButton(132, 21, 84, 34, '? Guide', 0x3f291c, () =>
      this.toggleFieldGuide()
    );
  }

  private addResetButton(): void {
    let armed = false;
    let disarmTimer: Phaser.Time.TimerEvent | null = null;
    this.makeHeaderButton(28, 61, 114, 26, '↺ Reset Stars', 0x3a2419, (lbl, redraw) => {
      if (!armed) {
        armed = true;
        lbl.setText('Confirm Reset?');
        redraw(0x7f1d1d);
        disarmTimer?.remove(false);
        disarmTimer = this.time.delayedCall(3500, () => {
          armed = false;
          lbl.setText('↺ Reset Stars');
          redraw(0x3a2419);
        });
        return;
      }
      disarmTimer?.remove(false);
      clearProgress();
      soundFX.playUndo();
      this.scene.restart({ studio: this.selectedStudio });
    });
  }

  private toggleFieldGuide(): void {
    if (this.guideModal) {
      this.guideModal.destroy(true);
      this.guideModal = null;
    } else {
      this.guideModal = createFieldGuideModal(this, () => {
        this.guideModal?.destroy(true);
        this.guideModal = null;
      });
    }
  }

  private setupKeyboard(): void {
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

      if (event.key >= '1' && event.key <= '5') {
        const studioId = Number(event.key);
        if (this.selectedStudio !== studioId) {
          this.selectedStudio = studioId;
          this.selectedCardIdx = 0;
          this.renderStudioTabs();
          this.renderPhaseCards();
        }
        return;
      }

      const studioPhases = PHASES.filter((p) => p.level === this.selectedStudio);
      const maxIdx = Math.max(0, studioPhases.length - 1);

      switch (event.key) {
        case 'q':
        case 'Q':
        case '[':
          if (this.selectedStudio > 1) {
            this.selectedStudio--;
            this.selectedCardIdx = 0;
            this.renderStudioTabs();
            this.renderPhaseCards();
          }
          break;
        case 'e':
        case 'E':
        case ']':
          if (this.selectedStudio < STUDIOS.length) {
            this.selectedStudio++;
            this.selectedCardIdx = 0;
            this.renderStudioTabs();
            this.renderPhaseCards();
          }
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          this.selectedCardIdx = Math.min(maxIdx, this.selectedCardIdx + 1);
          this.renderPhaseCards();
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          this.selectedCardIdx = Math.max(0, this.selectedCardIdx - 1);
          this.renderPhaseCards();
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          if (this.selectedCardIdx + 2 <= maxIdx) {
            this.selectedCardIdx += 2;
            this.renderPhaseCards();
          }
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          if (this.selectedCardIdx - 2 >= 0) {
            this.selectedCardIdx -= 2;
            this.renderPhaseCards();
          }
          break;
        case 'Enter':
        case ' ': {
          event.preventDefault();
          const chosen = studioPhases[this.selectedCardIdx];
          if (chosen) {
            this.scene.start('GameScene', { phaseId: chosen.id });
          }
          break;
        }
        case 'm':
        case 'M': {
          const muted = soundFX.toggleMute();
          this.muteLbl.setText(muted ? '🔇 Muted' : '🔊 Sound');
          break;
        }
      }
    });
  }

  private renderStudioTabs(): void {
    this.tabsContainer.removeAll(true);
    const { width } = this.scale;
    const tabW = 172;
    const gap = 10;
    const totalW = STUDIOS.length * tabW + (STUDIOS.length - 1) * gap;
    const startX = (width - totalW) / 2;
    const y = 106;

    STUDIOS.forEach((studio, idx) => {
      const x = startX + idx * (tabW + gap);
      const active = studio.id === this.selectedStudio;

      const bg = this.add.graphics();
      bg.fillStyle(active ? 0x4d311f : 0x2c1d14, 1);
      bg.lineStyle(2, active ? 0xd93829 : 0x6b4b30, 1);
      bg.fillRoundedRect(x, y, tabW, 50, 8);
      bg.strokeRoundedRect(x, y, tabW, 50, 8);

      const label = this.add
        .text(x + tabW / 2, y + 17, `${studio.id}. ${studio.name}`, {
          fontSize: '12px',
          fontStyle: 'bold',
          color: active ? '#f6e7cb' : '#ccb28e',
        })
        .setOrigin(0.5);

      const studioStatus = getStudioStatus(this.progress, PHASES, studio.id);
      const sub = this.add
        .text(
          x + tabW / 2 - (studioStatus.allCleared ? 8 : 0),
          y + 35,
          `★ ${studioStatus.stars}/${studioStatus.maxStars} · ${studioStatus.clearedCount}/${studioStatus.totalCount}`,
          {
            fontSize: '11px',
            color: active ? '#eab308' : '#9c7f5c',
          }
        )
        .setOrigin(0.5);

      const sealObjs: Phaser.GameObjects.GameObject[] = [];
      if (studioStatus.allCleared) {
        const sealX = x + tabW - 16;
        const sealY = y + 35;
        const seal = this.add.graphics();
        seal.fillStyle(studioStatus.mastered ? 0xca8a04 : 0xb91c1c, 1);
        seal.lineStyle(
          1.5,
          studioStatus.mastered ? 0xfef08a : 0xfca5a5,
          1
        );
        seal.fillCircle(sealX, sealY, 8);
        seal.strokeCircle(sealX, sealY, 8);
        const sealTxt = this.add
          .text(sealX, sealY, studioStatus.mastered ? '★' : '✓', {
            fontSize: '10px',
            fontStyle: 'bold',
            color: '#fff8eb',
          })
          .setOrigin(0.5);
        sealObjs.push(seal, sealTxt);
      }

      const hit = this.add
        .zone(x + tabW / 2, y + 25, tabW, 50)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        if (this.selectedStudio !== studio.id) {
          this.selectedStudio = studio.id;
          this.selectedCardIdx = 0;
          this.renderStudioTabs();
          this.renderPhaseCards();
        }
      });

      this.tabsContainer.add([bg, label, sub, ...sealObjs, hit]);
    });
  }

  private renderPhaseCards(): void {
    this.cardsContainer.removeAll(true);
    const { width } = this.scale;
    const studioMeta = STUDIOS.find((s) => s.id === this.selectedStudio)!;
    const studioPhases = PHASES.filter((p) => p.level === this.selectedStudio);

    const sub = this.add
      .text(
        width / 2,
        180,
        `Level ${studioMeta.id}: ${studioMeta.name} — ${studioMeta.subtitle}  [1–5 Studios · Arrows + Enter]`,
        {
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f0cfa0',
        }
      )
      .setOrigin(0.5);
    this.cardsContainer.add(sub);

    const cols = 2;
    const cardW = 400;
    const cardH = 166;
    const gapX = 24;
    const gapY = 20;
    const gridW = cols * cardW + gapX;
    const startX = (width - gridW) / 2;
    const startY = 212;

    studioPhases.forEach((phase, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      const saved = this.progress[phase.id];
      const stars = saved?.bestStars ?? 0;
      const focused = i === this.selectedCardIdx;

      const card = this.add.graphics();
      const drawCard = (highlight: boolean) => {
        card.clear();
        card.fillStyle(highlight ? 0xfaf0dc : 0xf2e3c6, 1);
        card.lineStyle(
          highlight ? 3 : 2.5,
          highlight ? 0xd93829 : stars > 0 ? 0xeab308 : 0x7c5938,
          1
        );
        card.fillRoundedRect(x, y, cardW, cardH, 12);
        card.strokeRoundedRect(x, y, cardW, cardH, 12);
      };
      drawCard(focused);

      const badge = this.add
        .text(x + 18, y + 16, `PHASE ${phase.id} · ${phase.seamPattern.toUpperCase()}`, {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#9a3412',
        })
        .setOrigin(0, 0);

      const title = this.add
        .text(x + 18, y + 36, phase.name, {
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#2b1b12',
        })
        .setOrigin(0, 0);

      const cycleStr = phase.tempCycle
        ? `${phase.tempCycle.warmSec}s/${phase.tempCycle.coolSec}s cycle`
        : 'Steady room';
      const blotStr =
        phase.blots.length > 0
          ? `${phase.blots.length} blot${phase.blots.length > 1 ? 's' : ''} (${phase.blots[0].spreadIntervalSec}s)`
          : 'No ink';
      const info = this.add
        .text(
          x + 18,
          y + 68,
          `${phase.posts.length} posts · Spool ${phase.spool} · ${cycleStr} · ${blotStr}`,
          {
            fontSize: '13px',
            color: '#5c402d',
          }
        )
        .setOrigin(0, 0);

      const extras: string[] = [];
      if (phase.blotterPads.length > 0) extras.push(`${phase.blotterPads.length} blotter pads`);
      if (phase.oneWayTiles.length > 0) extras.push('one-way gusts');
      if (phase.alternateStart) extras.push('2 start points');
      if (phase.posts.some((p) => p.requiredWraps >= 3)) extras.push('3-wrap posts');

      const extraTxt = this.add
        .text(
          x + 18,
          y + 90,
          extras.length > 0 ? extras.join(' · ') : `${phase.cols}×${phase.rows} parchment`,
          {
            fontSize: '12px',
            color: '#7c5938',
          }
        )
        .setOrigin(0, 0);

      const starStr = [1, 2, 3].map((s) => (s <= stars ? '★' : '☆')).join(' ');
      const starTxt = this.add
        .text(x + 18, y + 124, starStr, {
          fontSize: '21px',
          color: stars > 0 ? '#d97706' : '#b89f7d',
        })
        .setOrigin(0, 0);

      const bestChildren: Phaser.GameObjects.GameObject[] = [];
      if (saved && saved.bestStars > 0) {
        const parts = [`Best: ${saved.bestSpoolLeft}/${phase.spool}`];
        if (saved.bestMoves !== undefined) {
          parts.push(`${saved.bestMoves}st`);
        }
        if (saved.bestTimeSec !== undefined) {
          parts.push(formatDurationSec(saved.bestTimeSec));
        }
        const bestTxt = this.add
          .text(x + 108, y + 132, parts.join(' · '), {
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#6b4b30',
          })
          .setOrigin(0, 0);
        bestChildren.push(bestTxt);
      }

      const playTxt = this.add
        .text(x + cardW - 18, y + 130, 'STITCH ▶', {
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#b91c1c',
        })
        .setOrigin(1, 0);

      const hit = this.add
        .zone(x + cardW / 2, y + cardH / 2, cardW, cardH)
        .setInteractive({ useHandCursor: true });

      hit.on('pointerover', () => {
        if (this.selectedCardIdx !== i) {
          this.selectedCardIdx = i;
          this.renderPhaseCards();
        } else {
          drawCard(true);
        }
      });
      hit.on('pointerout', () => {
        drawCard(i === this.selectedCardIdx);
      });
      hit.on('pointerdown', () => {
        this.scene.start('GameScene', { phaseId: phase.id });
      });

      this.cardsContainer.add([
        card,
        badge,
        title,
        info,
        extraTxt,
        starTxt,
        ...bestChildren,
        playTxt,
        hit,
      ]);
    });
  }
}
