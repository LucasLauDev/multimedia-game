import { defaultLook, type BodyStateId, type ExerciseId, type Gender, type Look } from '../game/rig.ts';
import { isPlacementValid } from '../data/roomPlacement.ts';

function bodyFromWeightScoreFallback(score: number): BodyStateId {
  if (score >= 70) return 'obesity';
  if (score >= 40) return 'medium';
  return 'healthy';
}

export interface AudioPrefs {
  narration: boolean;
  sfx: boolean;
  volume: number; // 0..1 narration / voice volume
  music: boolean;
  musicVolume: number; // 0..1 background music volume
}

export interface CharacterProfile {
  name: string;
  created: boolean;
  look: Look;
}

export interface GameStats {
  hearts: number; // 0..100 (displayed as 10 Minecraft hearts)
  fullness: number; // 0..100 (0-25 Red Hungry, 26-75 Green Healthy, 76-100 Red Overfull)
  stamina: number; // 0..100 (depletes when exercising too much, recovers with rest/food)
  weightScore: number; // 0..100 (<40 healthy, 40-69 medium, >=70 obesity)
  coins: number; // integer >= 0 (NEVER negative)
  mealsEaten: number;
  workoutsDone: number;
}

export interface DecorationPosition {
  x: number;
  y: number;
}

export interface SavedGameState {
  version: number;
  character: CharacterProfile;
  stats: GameStats;
  ownedDecorations: string[];
  placedDecorations: string[];
  decorationPositions: Record<string, DecorationPosition>;
  rewardedVideos: string[];
  audio: AudioPrefs;
  activeExercise: ExerciseId;
  updatedAt: number;
}

export const STORAGE_KEY = 'happyplate_kids_encrypted_v1';
const SALT_TEXT = 'HappyPlateKids_ObesityAwareness_2026_Salt!';
const SECRET_PASSPHRASE = 'HPK-Kids-Wellness-LocalSave-Key-v1-9f3a7c2e';

export function clampCoins(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function clampPct(value: number, fallback = 50): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

export function createInitialGameState(): SavedGameState {
  const look = defaultLook('male');
  look.skinTone = 'peach';
  look.hairColor = 'espresso';
  return {
    version: 1,
    character: {
      name: '',
      created: false,
      look,
    },
    stats: {
      hearts: 90,
      fullness: 50,
      stamina: 90,
      weightScore: 28,
      coins: 30,
      mealsEaten: 0,
      workoutsDone: 0,
    },
    ownedDecorations: [],
    placedDecorations: [],
    decorationPositions: {},
    rewardedVideos: [],
    audio: {
      narration: true,
      sfx: true,
      volume: 0.85,
      music: true,
      musicVolume: 0.2,
    },
    activeExercise: 'standing',
    updatedAt: Date.now(),
  };
}

export function sanitizeGameState(raw: unknown): SavedGameState {
  const base = createInitialGameState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<SavedGameState>;

  const gender: Gender = obj.character?.look?.gender === 'female' ? 'female' : 'male';
  const defLook = defaultLook(gender);

  const weightScore = clampPct(obj.stats?.weightScore ?? base.stats.weightScore, 28);
  const derivedBody = bodyFromWeightScoreFallback(weightScore);

  const look: Look = {
    gender,
    body: derivedBody,
    outfit: typeof obj.character?.look?.outfit === 'string' ? obj.character.look.outfit : defLook.outfit,
    hair: typeof obj.character?.look?.hair === 'string' ? obj.character.look.hair : defLook.hair,
    expr: typeof obj.character?.look?.expr === 'string' ? obj.character.look.expr : defLook.expr,
    shoe: typeof obj.character?.look?.shoe === 'string' ? obj.character.look.shoe : defLook.shoe,
    acc: typeof obj.character?.look?.acc === 'string' ? obj.character.look.acc : null,
    skinTone: typeof obj.character?.look?.skinTone === 'string' ? obj.character.look.skinTone : gender === 'female' ? 'fair' : 'peach',
    hairColor: typeof obj.character?.look?.hairColor === 'string' ? obj.character.look.hairColor : gender === 'female' ? 'chestnut' : 'espresso',
  };

  const owned = Array.isArray(obj.ownedDecorations)
    ? Array.from(new Set(obj.ownedDecorations.filter((x): x is string => typeof x === 'string')))
    : [];
  const placed = Array.isArray(obj.placedDecorations)
    ? Array.from(new Set(obj.placedDecorations.filter((x): x is string => typeof x === 'string' && owned.includes(x))))
    : [];
  const decorationPositions: Record<string, DecorationPosition> = {};
  if (obj.decorationPositions && typeof obj.decorationPositions === 'object') {
    for (const [id, pos] of Object.entries(obj.decorationPositions)) {
      if (!placed.includes(id) || !pos || typeof pos !== 'object') continue;
      const x = Number((pos as DecorationPosition).x);
      const y = Number((pos as DecorationPosition).y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const next = {
        x: Math.max(0.04, Math.min(0.96, x)),
        y: Math.max(0.06, Math.min(0.94, y)),
      };
      if (!isPlacementValid(id, next.x, next.y)) continue;
      decorationPositions[id] = next;
    }
  }
  const videos = Array.isArray(obj.rewardedVideos)
    ? Array.from(new Set(obj.rewardedVideos.filter((x): x is string => typeof x === 'string')))
    : [];

  return {
    version: 1,
    character: {
      name: typeof obj.character?.name === 'string' ? obj.character.name.trim().slice(0, 20) : '',
      created: Boolean(obj.character?.created),
      look,
    },
    stats: {
      hearts: clampPct(obj.stats?.hearts ?? base.stats.hearts, 90),
      fullness: clampPct(obj.stats?.fullness ?? base.stats.fullness, 50),
      stamina: clampPct(obj.stats?.stamina ?? base.stats.stamina, 90),
      weightScore,
      coins: clampCoins(obj.stats?.coins ?? base.stats.coins),
      mealsEaten: clampCoins(obj.stats?.mealsEaten ?? 0),
      workoutsDone: clampCoins(obj.stats?.workoutsDone ?? 0),
    },
    ownedDecorations: owned,
    placedDecorations: placed,
    decorationPositions,
    rewardedVideos: videos,
    audio: {
      narration: typeof obj.audio?.narration === 'boolean' ? obj.audio.narration : true,
      sfx: typeof obj.audio?.sfx === 'boolean' ? obj.audio.sfx : true,
      volume: Number.isFinite(obj.audio?.volume) ? Math.max(0, Math.min(1, Number(obj.audio?.volume))) : 0.85,
      music: typeof obj.audio?.music === 'boolean' ? obj.audio.music : true,
      musicVolume: Number.isFinite(obj.audio?.musicVolume)
        ? Math.max(0, Math.min(1, Number(obj.audio?.musicVolume)))
        : 0.2,
    },
    activeExercise: 'standing',
    updatedAt: Date.now(),
  };
}

// --- Web Crypto AES-GCM 256-bit Encryption + Fallback Cipher ---
let cachedCryptoKey: CryptoKey | null = null;

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function getAesKey(): Promise<CryptoKey | null> {
  if (cachedCryptoKey) return cachedCryptoKey;
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  try {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(SECRET_PASSPHRASE),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    cachedCryptoKey = await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: enc.encode(SALT_TEXT),
        iterations: 50000,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    return cachedCryptoKey;
  } catch {
    return null;
  }
}

function xorFallbackEncrypt(plainText: string): string {
  const enc = new TextEncoder();
  const data = enc.encode(plainText);
  const key = enc.encode(SECRET_PASSPHRASE + SALT_TEXT);
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    out[i] = data[i] ^ key[i % key.length] ^ ((i * 31) & 0xff);
  }
  return `obf:v1:${bytesToBase64(out)}`;
}

function xorFallbackDecrypt(payload: string): string | null {
  if (!payload.startsWith('obf:v1:')) return null;
  try {
    const data = base64ToBytes(payload.slice('obf:v1:'.length));
    const enc = new TextEncoder();
    const key = enc.encode(SECRET_PASSPHRASE + SALT_TEXT);
    const out = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) {
      out[i] = data[i] ^ key[i % key.length] ^ ((i * 31) & 0xff);
    }
    return new TextDecoder().decode(out);
  } catch {
    return null;
  }
}

export async function encryptPayload(plainText: string): Promise<string> {
  const key = await getAesKey();
  if (!key) return xorFallbackEncrypt(plainText);
  try {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    return `enc:v1:${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuf))}`;
  } catch {
    return xorFallbackEncrypt(plainText);
  }
}

export async function decryptPayload(stored: string): Promise<string | null> {
  if (stored.startsWith('obf:v1:')) {
    return xorFallbackDecrypt(stored);
  }
  if (!stored.startsWith('enc:v1:')) return null;
  const parts = stored.split(':');
  if (parts.length !== 4) return null;
  const key = await getAesKey();
  if (!key) return null;
  try {
    const iv = base64ToBytes(parts[2]);
    const cipher = base64ToBytes(parts[3]);
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipher as BufferSource
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return null;
  }
}

export async function saveEncryptedState(state: SavedGameState): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const clean = sanitizeGameState(state);
    const json = JSON.stringify(clean);
    const encrypted = await encryptPayload(json);
    window.localStorage.setItem(STORAGE_KEY, encrypted);
    return true;
  } catch {
    return false;
  }
}

export async function loadEncryptedState(): Promise<SavedGameState> {
  if (typeof window === 'undefined') return createInitialGameState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialGameState();
    const decrypted = await decryptPayload(raw);
    if (!decrypted) return createInitialGameState();
    return sanitizeGameState(JSON.parse(decrypted));
  } catch {
    return createInitialGameState();
  }
}

export function clearEncryptedState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getRawEncryptedPreview(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? '';
    return raw.length > 52 ? `${raw.slice(0, 52)}…` : raw;
  } catch {
    return '';
  }
}
