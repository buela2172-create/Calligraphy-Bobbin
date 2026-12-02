# G1057 Calligraphy Bobbin — Game Design, 5 Levels & 20 Phases

Dec 2, 2026 · @Mr.Unique

## Overview

Calligraphy Bobbin is a Hard 2D action-puzzle where you steer a wind-driven bobbin rig across parchment studios and wind tensioned thread around posts to finish seam patterns. Three pressures fight you at once: the spool empties, a temperature cycle loosens and tightens the thread, and spreading ink blots block your route. Team T031 (leader Ajay K, AIDS department, mentor Dr. M. Amsaveni) enters it as G1057.

| Item | Detail |
| --- | --- |
| Game ID | G1057 |
| Genre | Action-puzzle (wind-driven) |
| Difficulty | Hard |
| Perspective | 2D top-down, grid-based |
| Platform | Web browser (desktop and mobile), no install |
| Structure | 5 levels, 4 phases each, 20 phases in total |
| Phase length | 45 to 90 seconds |

**Pitch:** stitch the whole pattern before the thread, the temperature and the ink all turn against you.

## How to play

Each phase shows a parchment grid with posts on it. Every post has a number, which is how many times thread must be wound around it. Wind every post to its number before the spool runs out.

1. **Pick a gust.** Choose a wind direction (up, down, left or right). The bobbin rig glides that way across the parchment and keeps going until it hits a post, a wall or an ink blot.
2. **Wind the post.** When the rig hits a post, it wraps one turn of thread around it. The post's counter drops by one.
3. **Watch tension.** Every wrap changes the thread tension. Wrap while the tension meter is in the green band, or the wrap slips and does not count.
4. **Read the temperature.** The room alternates between warm (the thread expands and loosens) and cool (the thread contracts and tightens). Time your wraps for the right moment.
5. **Beat the ink.** Blots spread across the parchment and seal off cells. Finish the posts near a blot first, or reroute before it closes the path.
6. **Finish the seam.** When every post shows zero, the pattern is complete and the phase is won. Leftover thread earns stars.

## Rules and systems

Four systems pull against the player, and all of them are deterministic, so every phase can be solved by planning. The numbers below are starting values to tune in playtesting.

| System | Rule | Player consequence |
| --- | --- | --- |
| Wind gust | One gust moves the rig in the chosen direction until it hits a post, wall or blot. Each cell crossed costs 1 thread unit | Plan routes so one gust does as much work as possible |
| Wrapping | Hitting a post adds one wrap and lowers its counter by 1. A post cannot be wrapped past its number | Wasted wraps cost thread and tension |
| Tension | Meter from 0 to 100, green band 30 to 80. A wrap at tension above 100 snaps the thread; below 30 it slips and does not count | Wraps have to be timed to the meter |
| Temperature cycle | Alternates warm and cool phases (5 to 8 seconds each depending on the phase). Warm lowers tension by 2 per second; cool raises it by 2 per second | Wait for the right half of the cycle, or lose thread |
| Ink blots | A blot appears at a marked cell and spreads one cell every 4 seconds. Blotted cells block the rig and cannot be wrapped | Do the posts nearest a blot first; blotter pads absorb a blot |
| Spool | Starts at 40 to 75 thread units and never refills | Efficient routes earn stars; running out fails the phase |

**Win:** every post counter reaches zero. **Fail:** the spool empties, the thread snaps 3 times, or ink seals a post that still needs wraps. **Stars:** 3 for finishing with more than 25% of the spool left, 2 for more than 10%, 1 for any win.

## Levels and phases

The game has 5 levels, called studios, and each studio has 4 phases, giving 20 phases. A level introduces one new pressure; its four phases build on it, and the fourth is a test that combines the level's ideas. The numbers are starting design values.

| Phase | Level | Seam pattern | Posts | Warm/cool (s) | Ink blots | Spool | New twist |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1. Parchment Studio | Straight seam | 3 | off | 0 | 40 | Gust, glide and wrap |
| 2 | 1. Parchment Studio | Zigzag seam | 4 | off | 0 | 45 | Posts that need 2 wraps |
| 3 | 1. Parchment Studio | Cross seam | 5 | off | 0 | 50 | Tension meter and green band |
| 4 | 1. Parchment Studio | Border seam | 6 | off | 0 | 55 | Level test: all basics |
| 5 | 2. Scribe's Loft | Straight seam | 4 | 8 / 8 | 0 | 50 | Warm phase loosens thread |
| 6 | 2. Scribe's Loft | Zigzag seam | 5 | 8 / 8 | 0 | 55 | Cool phase risks a snap |
| 7 | 2. Scribe's Loft | Spiral seam | 6 | 7 / 7 | 0 | 60 | Timing wraps to the cycle |
| 8 | 2. Scribe's Loft | Border seam | 7 | 6 / 6 | 0 | 65 | Level test: fast cycle |
| 9 | 3. Inkwell Hall | Straight seam | 5 | 8 / 8 | 1 | 55 | First spreading blot |
| 10 | 3. Inkwell Hall | Zigzag seam | 6 | 8 / 8 | 2 | 60 | Two blots, order matters |
| 11 | 3. Inkwell Hall | Cross seam | 7 | 7 / 7 | 2 | 65 | Blotter pads |
| 12 | 3. Inkwell Hall | Spiral seam | 8 | 7 / 7 | 3 | 70 | Level test: reroute around ink |
| 13 | 4. Illuminator's Vault | Lattice seam | 8 | 7 / 7 | 3 | 60 | Tight spool |
| 14 | 4. Illuminator's Vault | Wave seam | 9 | 6 / 6 | 3 | 60 | Posts with 3 wraps |
| 15 | 4. Illuminator's Vault | Star seam | 10 | 6 / 6 | 4 | 65 | Blots start next to posts |
| 16 | 4. Illuminator's Vault | Double border seam | 11 | 6 / 6 | 4 | 70 | Level test: all pressures |
| 17 | 5. Grand Scriptorium | Cascade seam | 10 | 6 / 6 | 4 | 60 | Blots spread faster (every 3 s) |
| 18 | 5. Grand Scriptorium | Mirror seam | 11 | 5 / 5 | 5 | 65 | Symmetric pattern, two start points |
| 19 | 5. Grand Scriptorium | Knot seam | 12 | 5 / 5 | 5 | 65 | One-way gust tiles |
| 20 | 5. Grand Scriptorium | Grand tapestry | 14 | 5 / 5 | 6 | 75 | Finale: everything together |

**Authoring:** each phase is one JSON file listing the grid size, posts and their counters, blot sources, blotter pads, cycle lengths and spool size. A solver checks that each phase can be finished with at least 15% of the spool left before it ships.

## Controls, UI and game feel

One action per move, so the game stays learnable even though it is Hard: choose a direction and let the wind carry the rig.

- **Desktop:** arrow keys or WASD choose the gust direction; R restarts the phase; Z undoes the last gust.
- **Mobile:** swipe in a direction, with large on-screen undo and restart buttons.
- **HUD:** spool gauge, tension meter with a green band, thermometer showing warm or cool and the seconds left in it, and a counter on every post.
- **Warnings:** the tension meter pulses before a snap, and a blot's next cell flashes 1 second before the ink reaches it.
- **Feedback:** a soft whoosh for each gust, a thread-pull sound on each wrap, a sharp snap sound on failure, and a brush-stroke sweep when a seam completes.

## Art and audio direction

A warm scriptorium look: cream parchment, dark ink and a single bright thread colour so the player's progress always reads clearly.

- **Palette:** cream and tan parchment, deep black-brown ink, vermilion red thread, gold for completed seams, soft blue for the cool phase and amber for the warm phase.
- **Sprites:** wooden posts with number tags, a brass bobbin rig, spreading ink blots with feathered edges, blotter pads. All original and drawn as vector shapes.
- **Effects:** the whole screen tints amber in the warm phase and blue in the cool phase, the thread sags visibly when loose and straightens when tight, and ink spreads with a slow ripple.
- **Audio:** a calm paper-and-pen ambient loop, short effects, and royalty-free or self-made music only.

## Tech stack

The recommended stack is TypeScript with Phaser 3, bundled by Vite and hosted free on GitHub Pages. It runs in any browser, needs no backend, and a small team can learn it in a few days. The same stack is proposed for the Galleon Planimeter entry, so the team can share tools and code.

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript | Type checks catch grid, timer and state bugs early |
| Game engine | Phaser 3 | 2D renderer, input, tweens, audio and scenes built in |
| Build tool | Vite | Fast reloads and a one-command production build |
| Timing | Fixed-step update loop (60 ticks per second) | Temperature cycle and ink spread stay deterministic |
| Phase data | JSON files | Designers tune posts, cycles and spools without touching code |
| Level editor | Tiled (optional) | Free visual grid editor that exports JSON |
| Art | Inkscape or Figma, exported as SVG and PNG | Free, and keeps one consistent style |
| Audio | Audacity, jsfxr, free music from OpenGameArt | Free tools and clear licences |
| Testing | Vitest | Unit tests for tension, cycle and ink logic |
| Version control | Git and GitHub | Shared repo and branches for the whole team |
| Hosting | GitHub Pages or Netlify | Free, gives a public link for judges |

**Alternatives:** Godot 4 (web export) if the team prefers an editor-based workflow, or plain HTML Canvas with no engine for minimum dependencies.

## Architecture and key algorithms

&#91;embedded content: one phase · 4 steps, 2 pressures, 1 decision\]

Each phase repeats gust, glide and wrap. Ink and temperature act on every cycle from below; a snap or an empty spool restarts the phase, and winding every post ends it.

**Gust.** The rig steps cell by cell in the chosen direction, spending 1 thread unit per cell, and stops when the next cell is a wall, a blot or a post.

**Tension.** Each fixed-step tick adds 2 per second in the cool phase and subtracts 2 per second in the warm phase. Each wrap adds 10. A wrap outside the 30 to 80 band either slips (below 30) or snaps (above 100).

**Ink spread.** Each blot source grows to one neighbouring cell on a fixed timer, in a fixed order, so every replay behaves the same.

**Solver.** A breadth-first search over gust sequences, with state (rig cell, post counters, tension, cycle step, ink step), proves each phase can be finished with at least 15% of the spool left.

## Development plan and team roles

The plan fits a 5-week build because this game has more systems than a pure puzzle. Week lengths assume the final submission is about five weeks out; stretch or shrink phases if the deadline differs.

| Week | Goal | Done when |
| --- | --- | --- |
| 1 | Prototype: grid, gust movement, post wrapping | Phase 1 can be won |
| 2 | Tension meter, spool and temperature cycle | Levels 1 and 2 (phases 1 to 8) playable |
| 3 | Ink blots, blotter pads and the solver | Level 3 (phases 9 to 12) playable |
| 4 | Levels 4 and 5, UI, art and sound | All 20 phases playable end to end |
| 5 | Balance pass, testing, hosting, demo video | Public link and submission package ready |

Suggested roles for a team of four (adjust to your actual headcount):

- **Gameplay programmer (Ajay K):** gusts, wrapping, tension, temperature and ink systems.
- **Level designer:** builds and playtests the 20 phases and runs the solver checks.
- **Artist and UI:** sprites, HUD, screen tints, animations.
- **Audio, QA and docs:** sounds, test passes, the submission write-up.

## Risks and mitigations

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Hard difficulty frustrates new players | High | Phases 1 to 4 have no cycle or ink; unlimited undo; show the next blot cell early |
| Too many systems at once | High | Add one system per level, and keep all numbers in JSON so they are easy to retune |
| Phases are unsolvable or too tight on thread | Medium | Run the solver on every phase and require at least 15% spool left |
| Tension and temperature feel unfair | Medium | Show the green band and a thermometer countdown; give a 1-second warning before a snap |
| Scope grows beyond 20 phases | High | Lock the phase count after week 3; polish beats extra content |
| Mobile swipes misfire | Medium | Dead-zone on swipes and big undo and restart buttons; test on a real phone in week 1 |
