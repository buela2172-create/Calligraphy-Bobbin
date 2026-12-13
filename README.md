# Calligraphy Bobbin (G1057)

A Hard 2D wind-driven action-puzzle built with **TypeScript**, **Phaser 3**, **Vite**, and **Vitest**.

## Getting Started

```powershell
npm install
npm test
npm run dev
```

To create a production build:

```powershell
npm run build
```

## Controls

- **Desktop:** Arrow keys or `WASD` to choose a gust direction, `Z` / `Backspace` to Undo, `R` to Restart, `Tab` to switch start point (Phase 18).
- **Mobile / Mouse:** Swipe anywhere on the parchment or use the on-screen directional pad, Undo, and Restart buttons.

## Structure

- `src/core/` — Fixed-step 60 TPS simulation (`engine.ts`) and A* solver (`solver.ts`).
- `src/levels/phases.json` — All 20 phases across 5 studios (*Parchment Studio*, *Scribe's Loft*, *Inkwell Hall*, *Illuminator's Vault*, *Grand Scriptorium*).
- `src/scenes/` — Phaser 3 `TitleScene` and `GameScene` with warm/cool tints, thread sag, blotter pads, one-way gusts, and 1-second ink warnings.
- `src/audio/` — Procedural Web Audio SFX.
- `tests/` — Vitest unit tests and 20-phase `>= 15%` spool solvability verification.
## About the Game

Calligraphy Bobbin is a 2D game project.
It provides an interactive gaming experience.
