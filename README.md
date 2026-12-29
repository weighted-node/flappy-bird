<div align="center">

# 🐤 Flappy Bird

A retro, browser-based Flappy Bird clone built with **HTML5 Canvas**, **CSS3**, and **Vanilla JavaScript**.  
No frameworks, no build tools, just pure 60 FPS arcade gameplay.

[![Live Demo](https://img.shields.io/badge/▶_Play_Live-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://flappy-bird-gold-ten.vercel.app)
[![HTML5](https://img.shields.io/badge/HTML5-Canvas-E34F26?style=for-the-badge&logo=html5&logoColor=white)]()
[![CSS3](https://img.shields.io/badge/CSS3-Styling-1572B6?style=for-the-badge&logo=css3&logoColor=white)]()
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)]()

</div>

---

## ✨ Features

- 🌗 **Light & Dark Mode** — Switch between a bright daytime sky and a starry night theme (automatically saved in `localStorage`).
- 🎯 **3 Difficulty Modes** — Toggle between **Easy**, **Medium**, and **Hard**, each tuning speed, pipe spacing, gap size, and gravity.
    - Moving pipes unlock on **Hard Mode** once you pass a score of `5`.
- 🪙 **Collectible Coins** — Grab golden coins placed inside pipe gaps for bonus points (`+2` / `+3` / `+5` depending on mode).
- 🏆 **Per-Mode High Scores** — Tracks your best score independently for every difficulty level, with a one-click **Reset HI** button.
- 🏅 **Medals** — Earn **Bronze** (10+), **Silver** (25+), **Gold** (50+), and **Platinum** (100+) medals on the game-over screen.
- 🔊 **Retro Sound Effects** — Synthesized 8-bit audio using the **Web Audio API** (zero external audio files needed).
- 💥 **Particles & Screen Shake** — Feather bursts on flap, gold sparkles on coin pickup, and hit-shake on collision.

---

## ⚙️ Difficulty Modes

| Mode | Speed | Pipe Gap | Spacing | Coin Bonus | Moving Pipes |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 🟢 **Easy** | `2.0` | `178px` | Wide | `+2` | No |
| 🟡 **Medium** | `2.6` | `152px` | Standard | `+3` | No |
| 🔴 **Hard** | `3.4` | `132px` | Dense | `+5` | Yes *(at score 5+)* |

---

## 🕹️ Controls

- **Flap / Start / Retry:** `Space`, `↑ Arrow`, `Click`, or `Tap`
- **Toggle Theme:** Top-right `Dark` / `Light` button
- **Change Difficulty:** Bottom-left `Easy` / `Med` / `Hard` pill bar
- **Reset High Score:** Bottom-right `Reset HI` button

---

## 📁 Project Structure

```text
flappy-bird/
├── index.html   # Layout, canvas, and HUD controls
├── style.css    # Dual themes, responsive styling, and pill buttons
├── game.js      # Game loop, physics, coins, particles, and Web Audio SFX
└── README.md    # Project documentation