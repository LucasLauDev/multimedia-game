import { assetUrl } from '../utils/assetUrl';
import type { AudioPrefs } from './storage';

const BGM_FILE = 'Dagored - Backyard (freetouse.com).mp3';
const DUCK_RATIO = 0.32;
const FADE_MS = 220;

let audio: HTMLAudioElement | null = null;
let enabled = true;
let userVolume = 0.2;
let ducked = false;
let videoBlocking = false;
let unlockBound = false;
let fadeTimer: number | null = null;
let currentVolume = 0.2;

function bgmUrl() {
  return assetUrl(`/game-assets/music/${encodeURIComponent(BGM_FILE)}`);
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function targetVolume() {
  if (!enabled || videoBlocking || userVolume <= 0) return 0;
  return ducked ? userVolume * DUCK_RATIO : userVolume;
}

function ensureAudio() {
  if (typeof window === 'undefined') return null;
  if (!audio) {
    audio = new Audio(bgmUrl());
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = currentVolume;
  }
  return audio;
}

function fadeTo(next: number) {
  const el = ensureAudio();
  if (!el) return;
  const goal = clamp01(next);
  if (fadeTimer !== null) {
    window.clearInterval(fadeTimer);
    fadeTimer = null;
  }
  const start = el.volume;
  const delta = goal - start;
  if (Math.abs(delta) < 0.01) {
    el.volume = goal;
    currentVolume = goal;
    return;
  }
  const startedAt = performance.now();
  fadeTimer = window.setInterval(() => {
    const t = Math.min(1, (performance.now() - startedAt) / FADE_MS);
    const value = clamp01(start + delta * t);
    el.volume = value;
    currentVolume = value;
    if (t >= 1 && fadeTimer !== null) {
      window.clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }, 30);
}

function pauseKeepPosition() {
  if (!audio) return;
  audio.pause();
}

async function tryPlay() {
  const el = ensureAudio();
  if (!el || !enabled || videoBlocking || userVolume <= 0) return;
  try {
    await el.play();
    fadeTo(targetVolume());
  } catch {
    bindUnlock();
  }
}

function bindUnlock() {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;
  const unlock = () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    unlockBound = false;
    void tryPlay();
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function startBgm(prefs: AudioPrefs) {
  syncBgm(prefs);
}

export function syncBgm(prefs: AudioPrefs) {
  enabled = prefs.music;
  userVolume = clamp01(prefs.musicVolume);
  const el = ensureAudio();
  if (!el) return;
  if (!enabled || videoBlocking || userVolume <= 0) {
    fadeTo(0);
    window.setTimeout(() => {
      if (!enabled || videoBlocking || userVolume <= 0) pauseKeepPosition();
    }, FADE_MS);
    return;
  }
  void tryPlay();
}

export function setBgmDucked(next: boolean) {
  ducked = next;
  if (!audio || audio.paused) return;
  fadeTo(targetVolume());
}

export function setBgmVideoPlaying(playing: boolean) {
  videoBlocking = playing;
  if (playing) {
    fadeTo(0);
    window.setTimeout(() => {
      if (videoBlocking) pauseKeepPosition();
    }, FADE_MS);
    return;
  }
  if (enabled && userVolume > 0) void tryPlay();
}

export function pauseBgm() {
  pauseKeepPosition();
}

export function stopBgm() {
  if (fadeTimer !== null) {
    window.clearInterval(fadeTimer);
    fadeTimer = null;
  }
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
    audio = null;
  }
  ducked = false;
  videoBlocking = false;
}

export function getBgmDebugState() {
  return {
    src: audio?.src ?? bgmUrl(),
    paused: audio?.paused ?? true,
    currentTime: audio?.currentTime ?? 0,
    volume: audio?.volume ?? 0,
    loop: audio?.loop ?? true,
    enabled,
    ducked,
    videoBlocking,
    userVolume,
  };
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __happyplateBgm?: typeof getBgmDebugState }).__happyplateBgm = getBgmDebugState;
}
