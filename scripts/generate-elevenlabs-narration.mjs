/**
 * Helper script to batch-generate all game TTS narration MP3 clips via ElevenLabs
 * (can be run directly with ELEVENLABS_API_KEY, or generated one-by-one via ElevenLabs MCP
 * and saved into public/game-assets/narration/<lineId>.mp3).
 *
 * Usage:
 *   $env:ELEVENLABS_API_KEY="your_key_here"; node scripts/generate-elevenlabs-narration.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const VOICE_ID = process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL'; // Sarah (warm, clear friendly guide)
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';
const API_KEY = process.env.ELEVENLABS_API_KEY;

const LINES = {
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
    'Here you can redesign your character anytime, replay voice guidance, or check your encrypted game save!',
};

async function main() {
  const outDir = path.resolve('public/game-assets/narration');
  await fs.mkdir(outDir, { recursive: true });

  if (!API_KEY) {
    console.error('Missing ELEVENLABS_API_KEY. Connect ElevenLabs MCP in Antigravity or set ELEVENLABS_API_KEY to generate MP3s.');
    process.exit(1);
  }

  const generated = [];
  for (const [id, text] of Object.entries(LINES)) {
    console.log(`Generating ${id}.mp3 ...`);
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
      method: 'POST',
      headers: {
        'xi-api-key': API_KEY,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: MODEL_ID,
        voice_settings: { stability: 0.55, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true },
      }),
    });
    if (!res.ok) {
      throw new Error(`ElevenLabs HTTP ${res.status}: ${await res.text()}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(path.join(outDir, `${id}.mp3`), buf);
    generated.push(id);
  }

  await fs.writeFile(
    path.join(outDir, 'manifest.json'),
    JSON.stringify({ voice: VOICE_ID, model: MODEL_ID, generated }, null, 2)
  );
  console.log(`Done! Generated ${generated.length} ElevenLabs narration clips.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
