import { assetUrl } from '../utils/assetUrl';
import type { AudioPrefs } from './storage';

export type NarrationLineId =
  | 'creator_welcome'
  | 'room_welcome'
  | 'fridge_guide'
  | 'diet_super'
  | 'diet_good'
  | 'diet_unhealthy'
  | 'diet_overfull'
  | 'hungry_warning'
  | 'exercise_guide'
  | 'exercise_great'
  | 'exercise_low_energy'
  | 'exercise_too_much'
  | 'store_guide'
  | 'store_bought'
  | 'learn_guide'
  | 'learn_reward'
  | 'settings_guide';

export const NARRATION_SCRIPTS: Record<NarrationLineId, string> = {
  creator_welcome:
    'Welcome to HappyPlate Kids! Type your hero name and customize your hairstyle, outfit, and colors to start!',
  room_welcome:
    'Welcome to your cozy room! Keep your fullness bar in the green zone, protect your hearts, and earn shiny coins!',
  fridge_guide:
    'Check the Food Pyramid! Pick foods from different healthy groups onto your meal dish, then eat them all together!',
  diet_super:
    'Five stars! That was a super balanced Food Pyramid meal! Your hearts grew stronger and you earned bonus coins!',
  diet_good:
    'Yummy! A balanced healthy dish gives your body steady energy and keeps your fullness in the green zone!',
  diet_unhealthy:
    'Uh oh! Too many sugary or fried snacks drain your hearts and increase body weight. Add fruits and veggies next time!',
  diet_overfull:
    'Whoa, your tummy is in the red overfull zone! Eating too much increases obesity risk. Let’s exercise to burn energy!',
  hungry_warning:
    'Your tummy is rumbling in the red hungry zone! Open the refrigerator and put together a healthy meal dish.',
  exercise_guide:
    'Time to get moving! Pick an exercise like walking, running, jumping, or stretching to stay fit and earn coins!',
  exercise_great:
    'Awesome workout! Moving your body burns extra calories, helps maintain a healthy weight, and earns coins!',
  exercise_low_energy:
    'Hold on! Your fullness energy is too low to exercise hard—working out on an empty stomach hurts your hearts! Eat first!',
  exercise_too_much:
    'Whoa, take a break! Exercising too much without resting drains your stamina and costs hearts. Rest for a moment!',
  store_guide:
    'Welcome to the Room Decoration Store! Spend your coins on cute rugs, plants, posters, and buddies for your bedroom!',
  store_bought:
    'Hooray! Your new decoration is placed inside your room. It looks so cozy!',
  learn_guide:
    'Welcome to the Learning Corner! Watch fun obesity awareness videos and answer the quick tip to earn bonus coins!',
  learn_reward:
    'Super smart! You finished the health lesson and earned shiny coins!',
  settings_guide:
    'Here you can redesign your character anytime, replay voice guidance, or adjust your game sounds!',
};

export interface NarrationStatus {
  lineId: NarrationLineId;
  text: string;
  speaking: boolean;
  source: 'elevenlabs' | 'webspeech' | 'caption';
}

type Listener = (status: NarrationStatus) => void;
const listeners = new Set<Listener>();

let currentStatus: NarrationStatus = {
  lineId: 'room_welcome',
  text: NARRATION_SCRIPTS.room_welcome,
  speaking: false,
  source: 'caption',
};

let elevenLabsManifest: Set<string> | null = null;
let manifestLoading: Promise<Set<string>> | null = null;

// Single-flight mutex state: guarantees at most ONE narration can ever run or speak at a time.
let activeRequestId = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let pendingSpeechTimer: number | null = null;
let lastSpokenKey = '';
let lastSpokenAt = 0;

let audioCtx: AudioContext | null = null;

function emit(next: NarrationStatus) {
  currentStatus = next;
  listeners.forEach((fn) => fn(currentStatus));
}

export function subscribeNarration(fn: Listener): () => void {
  listeners.add(fn);
  fn(currentStatus);
  return () => {
    listeners.delete(fn);
  };
}

export function getCurrentNarration(): NarrationStatus {
  return currentStatus;
}

async function loadElevenLabsManifest(): Promise<Set<string>> {
  if (elevenLabsManifest) return elevenLabsManifest;
  if (manifestLoading) return manifestLoading;
  manifestLoading = fetch(assetUrl('/game-assets/narration/manifest.json'))
    .then((r) => (r.ok ? r.json() : { generated: [] }))
    .then((data: { generated?: string[] }) => {
      const s = new Set(Array.isArray(data?.generated) ? data.generated : []);
      elevenLabsManifest = s;
      return s;
    })
    .catch(() => {
      const s = new Set<string>();
      elevenLabsManifest = s;
      return s;
    });
  return manifestLoading;
}

function abortCurrentPlayback(): void {
  if (pendingSpeechTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingSpeechTimer);
    pendingSpeechTimer = null;
  }
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (activeUtterance) {
    activeUtterance.onstart = null;
    activeUtterance.onend = null;
    activeUtterance.onerror = null;
    activeUtterance = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function stopSpeaking(): void {
  activeRequestId += 1;
  abortCurrentPlayback();
  if (currentStatus.speaking) {
    emit({ ...currentStatus, speaking: false });
  }
}

function pickFriendlyVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const preferredKeywords = ['aria', 'ana', 'jenny', 'samantha', 'google us english', 'zira', 'natural'];
  for (const kw of preferredKeywords) {
    const found = enVoices.find((v) => v.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return enVoices[0] ?? voices[0] ?? null;
}

export async function speakNarration(
  lineId: NarrationLineId,
  prefs: AudioPrefs,
  overrideText?: string,
  options?: { forceReplay?: boolean }
): Promise<void> {
  const text = overrideText ?? NARRATION_SCRIPTS[lineId];
  const dedupeKey = `${lineId}::${text}`;
  const now = Date.now();

  // Prevent duplicate simultaneous triggers (e.g., double clicks, rapid state updates, or identical line already speaking)
  if (!options?.forceReplay) {
    if (currentStatus.speaking && currentStatus.text === text) {
      return;
    }
    if (dedupeKey === lastSpokenKey && now - lastSpokenAt < 650) {
      return;
    }
  }

  lastSpokenKey = dedupeKey;
  lastSpokenAt = now;

  // Claim exclusive ownership of narration playback; invalidates any older in-flight async requests
  const reqId = ++activeRequestId;
  abortCurrentPlayback();

  if (!prefs.narration || prefs.volume <= 0) {
    emit({ lineId, text, speaking: false, source: 'caption' });
    return;
  }

  // 1. Check ElevenLabs pre-generated MP3 slot first
  const manifest = await loadElevenLabsManifest();
  if (reqId !== activeRequestId) return; // A newer narration or stopSpeaking() superseded us!

  if (manifest.has(lineId)) {
    try {
      const audio = new Audio(assetUrl(`/game-assets/narration/${lineId}.mp3`));
      audio.volume = Math.max(0, Math.min(1, prefs.volume));
      activeAudio = audio;
      emit({ lineId, text, speaking: true, source: 'elevenlabs' });

      audio.onended = () => {
        if (reqId !== activeRequestId || activeAudio !== audio) return;
        activeAudio = null;
        emit({ lineId, text, speaking: false, source: 'elevenlabs' });
      };
      audio.onerror = () => {
        if (reqId !== activeRequestId || activeAudio !== audio) return;
        activeAudio = null;
        speakWithWebSpeech(reqId, lineId, text, prefs.volume);
      };

      await audio.play();
      if (reqId !== activeRequestId) {
        // Another narration started while play() was resolving—stop this clip immediately!
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        if (activeAudio === audio) activeAudio = null;
      }
      return;
    } catch {
      if (activeAudio) {
        activeAudio.pause();
        activeAudio = null;
      }
      if (reqId !== activeRequestId) return;
    }
  }

  // 2. Fallback to friendly kid-paced Web Speech TTS
  speakWithWebSpeech(reqId, lineId, text, prefs.volume);
}

function speakWithWebSpeech(reqId: number, lineId: NarrationLineId, text: string, volume: number) {
  if (reqId !== activeRequestId) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    emit({ lineId, text, speaking: false, source: 'caption' });
    return;
  }

  // Ensure browser speech queue is completely flushed before speaking the new single utterance
  window.speechSynthesis.cancel();
  emit({ lineId, text, speaking: true, source: 'webspeech' });

  pendingSpeechTimer = window.setTimeout(() => {
    pendingSpeechTimer = null;
    if (reqId !== activeRequestId) return;

    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      activeUtterance = utter;

      const voice = pickFriendlyVoice();
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = 'en-US';
      }
      utter.rate = 0.96;
      utter.pitch = 1.08;
      utter.volume = Math.max(0, Math.min(1, volume));

      utter.onstart = () => {
        if (reqId !== activeRequestId || activeUtterance !== utter) {
          window.speechSynthesis.cancel();
          return;
        }
        emit({ lineId, text, speaking: true, source: 'webspeech' });
      };
      utter.onend = () => {
        if (reqId !== activeRequestId || activeUtterance !== utter) return;
        activeUtterance = null;
        emit({ lineId, text, speaking: false, source: 'webspeech' });
      };
      utter.onerror = () => {
        if (reqId !== activeRequestId || activeUtterance !== utter) return;
        activeUtterance = null;
        emit({ lineId, text, speaking: false, source: 'caption' });
      };

      window.speechSynthesis.speak(utter);
    } catch {
      if (reqId === activeRequestId) {
        activeUtterance = null;
        emit({ lineId, text, speaking: false, source: 'caption' });
      }
    }
  }, 45);
}

// ==================== PROCEDURAL SOUND EFFECTS ====================
export type SfxId = 'pop' | 'coin' | 'eat' | 'warn' | 'cheer' | 'buy';

export function playSfx(kind: SfxId, prefs: AudioPrefs): void {
  if (!prefs.sfx || prefs.volume <= 0 || typeof window === 'undefined') return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const vol = Math.min(0.28, prefs.volume * 0.25);

    const tone = (
      freq: number,
      start: number,
      dur: number,
      type: OscillatorType = 'sine',
      endFreq?: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + start + dur);
      }
      gain.gain.setValueAtTime(vol, now + start);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };

    switch (kind) {
      case 'pop':
        tone(520, 0, 0.07, 'sine', 760);
        break;
      case 'coin':
        tone(987.77, 0, 0.09, 'triangle');
        tone(1318.51, 0.08, 0.22, 'triangle');
        break;
      case 'eat':
        tone(340, 0, 0.08, 'triangle', 480);
        tone(460, 0.1, 0.09, 'triangle', 620);
        tone(580, 0.2, 0.12, 'sine', 780);
        break;
      case 'warn':
        tone(310, 0, 0.14, 'sawtooth', 220);
        tone(240, 0.16, 0.18, 'sawtooth', 175);
        break;
      case 'cheer':
        tone(523.25, 0, 0.1, 'triangle');
        tone(659.25, 0.09, 0.1, 'triangle');
        tone(783.99, 0.18, 0.1, 'triangle');
        tone(1046.5, 0.27, 0.25, 'triangle');
        break;
      case 'buy':
        tone(660, 0, 0.08, 'sine');
        tone(880, 0.08, 0.1, 'sine');
        tone(1174.66, 0.16, 0.2, 'triangle');
        break;
    }
  } catch {
    // ignore Web Audio autoplay blocks
  }
}
