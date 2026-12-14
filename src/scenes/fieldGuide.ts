import Phaser from 'phaser';

interface GuideItem {
  title: string;
  body: string;
  drawIcon: (g: Phaser.GameObjects.Graphics, cx: number, cy: number) => void;
}

const GUIDE_ITEMS: GuideItem[] = [
  {
    title: 'Wooden Posts & Coils',
    body: 'Glide into a post to wrap thread (+10 tension). Finish every wrap count (✓) to complete the seam.',
    drawIcon: (g, cx, cy) => {
      g.fillStyle(0x5c3a21, 1);
      g.lineStyle(2, 0x2b180d, 1);
      g.fillCircle(cx, cy, 13);
      g.strokeCircle(cx, cy, 13);
      g.lineStyle(2.5, 0xd93829, 0.95);
      g.strokeCircle(cx, cy, 16);
    },
  },
  {
    title: 'Tension Band (30–80)',
    body: 'Wraps only stick in the 30–80 green band. <30 slips loose; >80 slips tight; >100 snaps (3 snaps = fail).',
    drawIcon: (g, cx, cy) => {
      g.fillStyle(0x1b110c, 1);
      g.fillRoundedRect(cx - 7, cy - 16, 14, 32, 3);
      g.fillStyle(0x22c55e, 0.5);
      g.fillRect(cx - 5, cy - 9, 10, 16);
      g.fillStyle(0x4ade80, 1);
      g.fillRect(cx - 6, cy - 2, 12, 4);
    },
  },
  {
    title: 'Warm & Cool Cycles',
    body: 'Warm air eases tension (-4/s). Cool air tightens it (+2/s). Press Space / Wait 1s to time a wrap.',
    drawIcon: (g, cx, cy) => {
      g.fillStyle(0xfbbf24, 0.9);
      g.fillCircle(cx - 6, cy - 3, 7);
      g.fillStyle(0x38bdf8, 0.9);
      g.fillCircle(cx + 6, cy + 4, 7);
    },
  },
  {
    title: 'Ink Blots & 1s Warning',
    body: 'Ink spreads cell-by-cell; red flashing borders warn 1s ahead. If ink seals an unfinished post, you lose.',
    drawIcon: (g, cx, cy) => {
      g.fillStyle(0x1b1210, 0.92);
      g.fillCircle(cx - 2, cy, 11);
      g.lineStyle(2, 0xef4444, 0.95);
      g.strokeRect(cx + 4, cy - 12, 13, 13);
    },
  },
  {
    title: 'Blotter Pads & One-Ways',
    body: 'Green felt pads absorb the nearest ink blot when crossed. Blue arrows bend a gust mid-glide.',
    drawIcon: (g, cx, cy) => {
      g.fillStyle(0x16a34a, 0.35);
      g.lineStyle(2, 0x22c55e, 0.95);
      g.fillRoundedRect(cx - 16, cy - 10, 14, 20, 4);
      g.strokeRoundedRect(cx - 16, cy - 10, 14, 20, 4);
      g.fillStyle(0x0369a1, 0.95);
      g.fillTriangle(cx + 15, cy, cx + 4, cy - 8, cx + 4, cy + 8);
    },
  },
  {
    title: 'Controls & Star Targets',
    body: 'Arrows/WASD or Swipe to gust · Hover D-pad or Shift+Dir to preview · Z Undo · Tab switches dual starts.',
    drawIcon: (g, cx, cy) => {
      g.fillStyle(0xd97706, 1);
      g.lineStyle(2, 0x451a03, 1);
      g.fillCircle(cx, cy, 11);
      g.strokeCircle(cx, cy, 11);
      g.fillStyle(0xd93829, 1);
      g.fillCircle(cx, cy, 5);
    },
  },
];

export function createFieldGuideModal(
  scene: Phaser.Scene,
  onClose: () => void
): Phaser.GameObjects.Container {
  const { width, height } = scene.scale;
  const container = scene.add.container(0, 0).setDepth(60);

  const backdrop = scene.add
    .rectangle(width / 2, height / 2, width, height, 0x120a07, 0.78)
    .setInteractive();
  backdrop.on('pointerdown', onClose);

  const boxW = 720;
  const boxH = 472;
  const bx = (width - boxW) / 2;
  const by = (height - boxH) / 2;

  const panelHit = scene.add
    .zone(width / 2, height / 2, boxW, boxH)
    .setInteractive();

  const card = scene.add.graphics();
  card.fillStyle(0xf4e6cb, 1);
  card.lineStyle(3, 0x7c5938, 1);
  card.fillRoundedRect(bx, by, boxW, boxH, 16);
  card.strokeRoundedRect(bx, by, boxW, boxH, 16);

  const title = scene.add
    .text(width / 2, by + 32, 'SCRIPTORIUM FIELD GUIDE', {
      fontSize: '22px',
      fontStyle: 'bold',
      color: '#3b2213',
      letterSpacing: 2,
    })
    .setOrigin(0.5);

  const subtitle = scene.add
    .text(
      width / 2,
      by + 56,
      'Spend 1 thread per cell · Keep >25% spool for 3★ and >10% for 2★',
      {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#854d0e',
      }
    )
    .setOrigin(0.5);

  container.add([backdrop, panelHit, card, title, subtitle]);

  const colW = 322;
  const rowH = 104;
  const startX = bx + 28;
  const startY = by + 78;

  GUIDE_ITEMS.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ix = startX + col * (colW + 20);
    const iy = startY + row * (rowH + 12);

    const cell = scene.add.graphics();
    cell.fillStyle(0xead7b7, 0.9);
    cell.lineStyle(1.5, 0xb89b72, 1);
    cell.fillRoundedRect(ix, iy, colW, rowH, 10);
    cell.strokeRoundedRect(ix, iy, colW, rowH, 10);
    item.drawIcon(cell, ix + 30, iy + rowH / 2);

    const itemTitle = scene.add
      .text(ix + 58, iy + 14, item.title, {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#2b1b12',
      })
      .setOrigin(0, 0);

    const itemBody = scene.add
      .text(ix + 58, iy + 36, item.body, {
        fontSize: '12px',
        color: '#4e3524',
        wordWrap: { width: colW - 70 },
        lineSpacing: 2,
      })
      .setOrigin(0, 0);

    container.add([cell, itemTitle, itemBody]);
  });

  const btnW = 160;
  const btnH = 38;
  const btnX = width / 2 - btnW / 2;
  const btnY = by + boxH - 52;
  const btnBg = scene.add.graphics();
  const drawBtn = (hover: boolean) => {
    btnBg.clear();
    btnBg.fillStyle(hover ? 0x6b442d : 0x4b3122, 1);
    btnBg.lineStyle(1.5, hover ? 0xeab308 : 0x2b1b12, 1);
    btnBg.fillRoundedRect(btnX, btnY, btnW, btnH, 8);
    btnBg.strokeRoundedRect(btnX, btnY, btnW, btnH, 8);
  };
  drawBtn(false);

  const btnTxt = scene.add
    .text(width / 2, btnY + btnH / 2, 'Close  [H / Esc]', {
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#fff8eb',
    })
    .setOrigin(0.5);

  const btnZone = scene.add
    .zone(width / 2, btnY + btnH / 2, btnW, btnH)
    .setInteractive({ useHandCursor: true });
  btnZone.on('pointerover', () => drawBtn(true));
  btnZone.on('pointerout', () => drawBtn(false));
  btnZone.on('pointerdown', onClose);

  container.add([btnBg, btnTxt, btnZone]);
  return container;
}
