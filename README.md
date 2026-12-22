# HappyPlate Kids — Obesity Awareness Web Game for Children

**HappyPlate Kids** is a responsive, kid-friendly educational web game built with **React**, **TypeScript**, **Phaser 4**, and **Vite**. Designed for children on both laptops and mobile devices, it teaches balanced nutrition, portion control, daily physical activity, and childhood obesity prevention through interactive play.

---

## Core Gameplay & Features

### 1. Character Creator Studio
- Starts automatically on a player's first visit (and can be reopened anytime from **Settings** or by clicking the top-left Hero badge).
- Customize **Hero Name** (with quick name chips and a **Surprise Look** randomizer), **Boy / Girl**, **Skin Tone**, **Hairstyle**, **Hair Color**, **Clothes / Outfit**, **Shoes**, and **Accessories**.
- **Automatic Facial Expressions**: Players do not pick facial expressions manually; the system automatically sets the hero's expression (`happy`, `excited`, `surprised`, `worried`, `sad`, `tired`) in real time based on Hearts, Red→Green→Red Fullness zone, Energy stamina, obesity risk, and active workouts.

### 2. Full-Screen Home Room & Action Sidebar
- The **Home Room** fills the entire viewport (`100vw × 100dvh`) using proportional room-coordinate mapping so the hero stands right in the middle of a sunny bedroom surrounded by purchased decorations.
- A floating, kid-friendly **3D Candy Action Sidebar** (and bottom dock on mobile) navigates between each feature's **dedicated page**:
  - **🏠 My Room** — Full-screen interactive bedroom view with floating Coach Hearty voice guidance.
  - **🧊 Fridge** — Dedicated kitchen page featuring `Food_pyramid.jpeg`, an interactive **Meal Dish** (combine 2–5 foods on a plate and eat them together rather than one-by-one), and a **1–5 Star Diet Rating Report Card**.
  - **🏃 Exercise** — Dedicated workout page with a live animated stage (`Walking`, `Running`, `Jumping`, `Stretching`, and `Rest`), calorie/fullness burn feedback, and over-exertion safety alerts.
  - **🛍️ Store** — Dedicated Room Decoration Shop with 12 rugs, wall posters, plants/lamps, and cuddly buddies that can be bought with Coins and toggled inside the bedroom.
  - **🎬 Videos** — Dedicated Obesity Awareness Learning Cinema with kid-friendly YouTube videos, watch-progress tracking, and a quick takeaway quiz to earn Coins.
  - **⚙️ Settings** — Dedicated hero profile & audio page to redesign your hero, toggle Coach Hearty's voice narration and sound effects, adjust volume, or start a brand-new adventure.

### 3. Minecraft-Style Hearts, Red → Green → Red Fullness & Non-Negative Coins
- **❤️ Hearts (`0–100`, 10 Minecraft-style Hearts)**:
  - Decrease when eating sugary/fried junk treats, overeating into the red fullness zone, exercising while too hungry, or exercising too much without resting.
  - Recover when eating balanced Food Pyramid meals and doing safe, well-fueled exercise.
- **🍗 Fullness / Hunger (`0–100`, 10 Minecraft-style Drumsticks + Tri-Zone Gauge)**:
  - **Left Red Zone (`0–25%` — Too Hungry)**: Low energy; exercising on an empty stomach drains Hearts.
  - **Middle Green Zone (`26–75%` — Healthy Zone)**: Ideal balanced fullness and steady energy.
  - **Right Red Zone (`76–100%` — Overfull / Obesity Risk)**: Eating too much pushes fullness into Red, lowers Hearts, and shifts the character's body state (`healthy` → `medium` → `obesity`).
- **🪙 Coins Wallet**:
  - Strictly clamped to integers `>= 0` (`clampCoins`) across all rewards, ratings, and store purchases—coins can never become negative.

---

## Encrypted Local Storage Architecture

All player progress—including character appearance, name, hearts, fullness, stamina, body weight score, coins, owned/placed room decorations, completed video rewards, and audio preferences—is persisted in browser `localStorage` with **client-side encryption** (`src/systems/storage.ts`) and is **not** exposed in the player-facing Settings UI.

- **Storage Key**: `happyplate_kids_encrypted_v1`
- **Primary Cipher (`Web Crypto API`)**:
  - **Algorithm**: `AES-GCM` (256-bit authenticated encryption, providing both confidentiality and tamper-detection).
  - **Key Derivation**: `PBKDF2` with `SHA-256`, salted (`HappyPlateKids_ObesityAwareness_2026_Salt!`), `50,000` iterations.
  - **IV Generation**: Fresh cryptographically random 12-byte initialization vector (`crypto.getRandomValues(new Uint8Array(12))`) generated on every save.
  - **Stored Envelope Format**:
    ```text
    enc:v1:<base64_12_byte_iv>:<base64_aes_gcm_ciphertext_and_auth_tag>
    ```
- **Non-Secure Context Fallback**:
  - If `window.crypto.subtle` is unavailable (for example, testing over plain `http://` on a local mobile LAN IP), `storage.ts` automatically falls back to a keyed stream obfuscation envelope (`obf:v1:<base64_payload>`) so saves remain unreadable in plain text and continue working seamlessly across devices.
- **State Sanitization on Decrypt**:
  - Upon decryption, `sanitizeGameState()` validates all schema fields, clamps percentages to `0..100`, enforces `coins = Math.max(0, Math.floor(coins))`, and verifies that placed decorations belong to `ownedDecorations`. If ciphertext is corrupted or tampered with, AES-GCM authentication fails safely and falls back to a clean initial state.

---

## Narration & ElevenLabs TTS Integration

Guided gameplay narration is managed in `src/systems/narration.ts`:
1. **ElevenLabs Pre-Generated Audio Slots**: Checks `public/game-assets/narration/manifest.json` and plays `/game-assets/narration/<lineId>.mp3` whenever ElevenLabs clips are present.
2. **Automatic Web Speech Fallback**: Smoothly falls back to kid-paced browser Text-to-Speech (`window.speechSynthesis`) plus procedural Web Audio sound effects so spoken guidance works immediately out of the box.

To batch-generate all 17 MP3 narration files via ElevenLabs API (or generate them via the ElevenLabs MCP server into `public/game-assets/narration/`):

```powershell
$env:ELEVENLABS_API_KEY="your_elevenlabs_api_key"
node scripts/generate-elevenlabs-narration.mjs
```

---

## Getting Started

```powershell
# Start local development server
pnpm run dev

# Run ESLint checks
pnpm run lint

# Typecheck and build production bundle into dist/
pnpm run build
```

### Routes
- `/` — **HappyPlate Kids** main obesity awareness game.
- `/admin` — Developer character rig & 60-food asset simulator.
