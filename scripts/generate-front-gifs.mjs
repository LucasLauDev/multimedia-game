import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const CHAR_DIR = path.join(ROOT, 'public', 'game-assets', 'characters');
const RIG_DIR = path.join(ROOT, 'public', 'game-assets', 'rig');
const SCRATCH_DIR = 'C:/Users/lauta/.gemini/antigravity/brain/34e66cc0-4d52-434a-a41a-21bf527f7efd/scratch';

const HEAD_SIZE = 180;
const CANON_EYE_X = 90;
const CANON_EYE_Y = 96;

function fileToDataUri(p) {
  return `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
}

/**
 * Evaluates front-facing pose at normalized cycle t in [0, 1)
 */
export function evaluateFrontExercisePose(exercise, t) {
  const phi = t * Math.PI * 2;

  if (exercise === 'standing') {
    const b = Math.sin(phi);
    return {
      bodyDx: 0,
      bodyDy: -b * 2,
      torsoRot: 0,
      torsoScaleY: 1 + b * 0.014,
      headRot: b * 1.4,
      headDy: -b * 0.8,
      armL: { rot: 2.5 * b + 1.5, dx: 0, dy: 0, scale: 1, inFront: true },
      armR: { rot: -2.5 * b - 1.5, dx: 0, dy: 0, scale: 1, inFront: true },
      legL: { rot: 0, dx: 0, dy: 0, scaleX: 1, scaleY: 1, shoeDy: 0, shoeScale: 1, shade: 1 },
      legR: { rot: 0, dx: 0, dy: 0, scaleX: 1, scaleY: 1, shoeDy: 0, shoeScale: 1, shade: 1 },
    };
  }

  if (exercise === 'walking') {
    const s = Math.sin(phi);
    const c = Math.cos(phi);
    const liftL = Math.max(0, s);
    const recL = Math.max(0, -s);
    const liftR = Math.max(0, -s);
    const recR = Math.max(0, s);

    return {
      bodyDx: c * 3.2,
      bodyDy: -Math.abs(s) * 5.5 + 1.5,
      torsoRot: c * 2.2,
      torsoScaleY: 1,
      headRot: -c * 1.6,
      headDy: -Math.abs(s) * 1.2,
      // Counter-phase arm swing: Right arm swings forward when Left leg steps forward!
      armL: {
        rot: -s * 11,
        dx: liftR * 3,
        dy: -liftR * 6 - recR * 1.5,
        scale: 1 + (liftR - recR) * 0.07,
        inFront: liftR >= recR,
      },
      armR: {
        rot: -s * 11,
        dx: -liftL * 3,
        dy: -liftL * 6 - recL * 1.5,
        scale: 1 + (liftL - recL) * 0.07,
        inFront: liftL >= recL,
      },
      legL: {
        rot: c * 1.5,
        dx: liftL * 1.5,
        dy: -liftL * 12 - recL * 2,
        scaleX: 1 + liftL * 0.05 - recL * 0.04,
        scaleY: 1 - liftL * 0.11 - recL * 0.03,
        shoeDy: -liftL * 14 - recL * 2.5,
        shoeScale: 1 + liftL * 0.08 - recL * 0.06,
        shade: 1 - recL * 0.09,
      },
      legR: {
        rot: c * 1.5,
        dx: -liftR * 1.5,
        dy: -liftR * 12 - recR * 2,
        scaleX: 1 + liftR * 0.05 - recR * 0.04,
        scaleY: 1 - liftR * 0.11 - recR * 0.03,
        shoeDy: -liftR * 14 - recR * 2.5,
        shoeScale: 1 + liftR * 0.08 - recR * 0.06,
        shade: 1 - recR * 0.09,
      },
    };
  }

  if (exercise === 'running') {
    const s = Math.sin(phi);
    const c = Math.cos(phi);
    const liftL = Math.pow(Math.max(0, s), 0.85);
    const recL = Math.pow(Math.max(0, -s), 0.85);
    const liftR = Math.pow(Math.max(0, -s), 0.85);
    const recR = Math.pow(Math.max(0, s), 0.85);
    const flight = Math.pow(Math.abs(s), 0.8);

    return {
      bodyDx: c * 4.8,
      bodyDy: -flight * 14 + 3,
      torsoRot: c * 4.2,
      torsoScaleY: 0.98 + flight * 0.03,
      headRot: -c * 2.8,
      headDy: 2.5 - flight * 2,
      armL: {
        rot: -s * 22 + 8,
        dx: liftR * 6,
        dy: -liftR * 13 - recR * 5,
        scale: 1 + liftR * 0.10 - recR * 0.10,
        inFront: liftR >= 0.2,
      },
      armR: {
        rot: -s * 22 - 8,
        dx: -liftL * 6,
        dy: -liftL * 13 - recL * 5,
        scale: 1 + liftL * 0.10 - recL * 0.10,
        inFront: liftL >= 0.2,
      },
      legL: {
        rot: c * 3,
        dx: liftL * 2.5,
        dy: -liftL * 21 - recL * 13,
        scaleX: 1 + liftL * 0.08 - recL * 0.07,
        scaleY: 1 - liftL * 0.20 - recL * 0.15,
        shoeDy: -liftL * 24 - recL * 17,
        shoeScale: 1 + liftL * 0.12 - recL * 0.15,
        shade: 1 - recL * 0.15,
      },
      legR: {
        rot: c * 3,
        dx: -liftR * 2.5,
        dy: -liftR * 21 - recR * 13,
        scaleX: 1 + liftR * 0.08 - recR * 0.07,
        scaleY: 1 - liftR * 0.20 - recR * 0.15,
        shoeDy: -liftR * 24 - recR * 17,
        shoeScale: 1 + liftR * 0.12 - recR * 0.15,
        shade: 1 - recR * 0.15,
      },
    };
  }

  if (exercise === 'jumping') {
    // True front-facing Jumping Jacks / Star Jump!
    if (t < 0.22) {
      const p = Math.sin((t / 0.22) * Math.PI);
      return {
        bodyDx: 0,
        bodyDy: p * 9,
        torsoRot: 0,
        torsoScaleY: 1 - p * 0.05,
        headRot: 0,
        headDy: p * 2,
        armL: { rot: -10 * p, dx: 0, dy: 2 * p, scale: 1, inFront: true },
        armR: { rot: 10 * p, dx: 0, dy: 2 * p, scale: 1, inFront: true },
        legL: { rot: 4 * p, dx: 0, dy: 0, scaleX: 1 + 0.04 * p, scaleY: 1 - 0.11 * p, shoeDy: -p * 8, shoeScale: 1, shade: 1 },
        legR: { rot: -4 * p, dx: 0, dy: 0, scaleX: 1 + 0.04 * p, scaleY: 1 - 0.11 * p, shoeDy: -p * 8, shoeScale: 1, shade: 1 },
      };
    }
    if (t < 0.78) {
      const u = (t - 0.22) / 0.56;
      const arc = 4 * u * (1 - u);
      return {
        bodyDx: 0,
        bodyDy: -arc * 36,
        torsoRot: 0,
        torsoScaleY: 1 + arc * 0.04,
        headRot: 0,
        headDy: -arc * 2,
        // Arms sweep wide outward & overhead in Jumping Jack!
        armL: { rot: 126 * arc, dx: 0, dy: 0, scale: 1, inFront: false },
        armR: { rot: -126 * arc, dx: 0, dy: 0, scale: 1, inFront: false },
        // Legs spread into mid-air star jump!
        legL: { rot: 22 * arc, dx: 0, dy: 0, scaleX: 1, scaleY: 1, shoeDy: 0, shoeScale: 1, shade: 1 },
        legR: { rot: -22 * arc, dx: 0, dy: 0, scaleX: 1, scaleY: 1, shoeDy: 0, shoeScale: 1, shade: 1 },
      };
    }
    const p = Math.sin(((t - 0.78) / 0.22) * Math.PI);
    return {
      bodyDx: 0,
      bodyDy: p * 10,
      torsoRot: 0,
      torsoScaleY: 1 - p * 0.06,
      headRot: 0,
      headDy: p * 2,
      armL: { rot: -8 * p, dx: 0, dy: 2 * p, scale: 1, inFront: true },
      armR: { rot: 8 * p, dx: 0, dy: 2 * p, scale: 1, inFront: true },
      legL: { rot: 4 * p, dx: 0, dy: 0, scaleX: 1 + 0.05 * p, scaleY: 1 - 0.12 * p, shoeDy: -p * 9, shoeScale: 1, shade: 1 },
      legR: { rot: -4 * p, dx: 0, dy: 0, scaleX: 1 + 0.05 * p, scaleY: 1 - 0.12 * p, shoeDy: -p * 9, shoeScale: 1, shade: 1 },
    };
  }

  // stretching: Front-facing Side-to-Side Overhead Stretch!
  const raw = Math.sin(phi);
  const s = Math.sign(raw) * Math.pow(Math.abs(raw), 0.75);
  const pos = Math.max(0, s);
  const neg = Math.max(0, -s);

  return {
    bodyDx: s * 4,
    bodyDy: Math.abs(s) * 2,
    torsoRot: s * 11,
    torsoScaleY: 1 + Math.abs(s) * 0.02,
    headRot: s * 14,
    headDy: 0,
    armL: { rot: pos > 0 ? 136 * pos : -14 * neg, dx: 0, dy: 0, scale: 1, inFront: pos === 0 },
    armR: { rot: neg > 0 ? -136 * neg : 14 * pos, dx: 0, dy: 0, scale: 1, inFront: neg === 0 },
    legL: { rot: 9 - s * 3, dx: 0, dy: 0, scaleX: 1, scaleY: 1, shoeDy: 0, shoeScale: 1, shade: 1 },
    legR: { rot: -9 - s * 3, dx: 0, dy: 0, scaleX: 1, scaleY: 1, shoeDy: 0, shoeScale: 1, shade: 1 },
  };
}

function renderFrontFrameSvg(m, uris, pose) {
  // Output 260 x 356 canvas (top offset OY = 40 so overhead arms & high jumps never clip!)
  const CW = 260;
  const CH = 356;
  const OY = 40;

  const bx = pose.bodyDx;
  const by = OY + pose.bodyDy;

  const headW = HEAD_SIZE * m.headScale * m.headCheekMult;
  const headH = HEAD_SIZE * m.headScale;
  const headPivotX = m.centerX + bx;
  const headPivotY = m.eyeY + by + pose.headDy + 39 * m.headScale; // chin pivot
  const headImgX = -(CANON_EYE_X / HEAD_SIZE) * headW;
  const headImgY = -((CANON_EYE_Y + 39) / HEAD_SIZE) * headH;
  const totalHeadRot = pose.torsoRot * 0.65 + pose.headRot;

  const torsoPivotX = m.centerX;
  const torsoPivotY = m.crotchY;

  const renderArm = (side, armPose, shX) => {
    const uri = side === 'L' ? uris.armL : uris.armR;
    // Pivot around shoulder (shX, m.shY) inside body group!
    return `
      <g transform="translate(${(shX + armPose.dx).toFixed(2)}, ${(m.shY + armPose.dy).toFixed(2)}) rotate(${armPose.rot.toFixed(2)}) scale(${armPose.scale.toFixed(3)}) translate(${(-shX).toFixed(2)}, ${(-m.shY).toFixed(2)})">
        <image href="${uri}" x="0" y="0" width="260" height="320"/>
      </g>
    `;
  };

  const renderLegAndShoe = (side, legPose, hipX, ankleX) => {
    const legUri = side === 'L' ? uris.legL : uris.legR;
    const shoeUri = side === 'L' ? uris.shoeL : uris.shoeR;
    const shoeOffsetX = side === 'L' ? ankleX - 46 * 0.54 : ankleX - 46 * 0.46;
    const shoeOffsetY = m.footY - 32 + legPose.shoeDy;
    const filterAttr = legPose.shade < 0.97 ? `opacity="${(0.88 + legPose.shade * 0.12).toFixed(2)}"` : '';

    return `
      <g ${filterAttr} transform="translate(${(hipX + legPose.dx).toFixed(2)}, ${(m.crotchY + legPose.dy).toFixed(2)}) rotate(${legPose.rot.toFixed(2)}) scale(${legPose.scaleX.toFixed(3)}, ${legPose.scaleY.toFixed(3)}) translate(${(-hipX).toFixed(2)}, ${(-m.crotchY).toFixed(2)})">
        <image href="${legUri}" x="0" y="0" width="260" height="320"/>
        <g transform="translate(${ankleX.toFixed(2)}, ${(shoeOffsetY + 17).toFixed(2)}) scale(${legPose.shoeScale.toFixed(3)}) translate(${(-ankleX).toFixed(2)}, ${(-(shoeOffsetY + 17)).toFixed(2)})">
          <image href="${shoeUri}" x="${shoeOffsetX.toFixed(2)}" y="${shoeOffsetY.toFixed(2)}" width="46" height="34"/>
        </g>
      </g>
    `;
  };

  const liftAir = Math.max(0, -pose.bodyDy);
  const shadowRx = Math.max(24, 52 - liftAir * 0.55);
  const shadowOp = Math.max(0.11, 0.25 - liftAir * 0.003);

  const armLSvg = renderArm('L', pose.armL, m.leftShX);
  const armRSvg = renderArm('R', pose.armR, m.rightShX);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="${CH}" viewBox="0 0 ${CW} ${CH}">
    <!-- Ground contact shadow -->
    <ellipse cx="${(m.centerX + bx * 0.5).toFixed(1)}" cy="${(OY + m.footY + 2).toFixed(1)}" rx="${shadowRx.toFixed(1)}" ry="10" fill="#0F172A" opacity="${shadowOp.toFixed(2)}"/>

    <!-- Back Hair (moves with head, tucked behind shoulders!) -->
    <g transform="translate(${headPivotX.toFixed(2)}, ${headPivotY.toFixed(2)}) rotate(${totalHeadRot.toFixed(2)})">
      <image href="${uris.backHair}" x="${headImgX.toFixed(2)}" y="${headImgY.toFixed(2)}" width="${headW.toFixed(2)}" height="${headH.toFixed(2)}"/>
    </g>

    <!-- Legs (behind torso/skirt hem - moves UP with bodyDy during jumps!) -->
    <g transform="translate(${bx.toFixed(2)}, ${by.toFixed(2)})">
      ${pose.legL.shade <= pose.legR.shade
        ? renderLegAndShoe('L', pose.legL, m.leftHipX, m.leftAnkleX) + renderLegAndShoe('R', pose.legR, m.rightHipX, m.rightAnkleX)
        : renderLegAndShoe('R', pose.legR, m.rightHipX, m.rightAnkleX) + renderLegAndShoe('L', pose.legL, m.leftHipX, m.leftAnkleX)
      }
    </g>

    <!-- Upper Body Group (Torso + Back/Front Arms) -->
    <g transform="translate(${(torsoPivotX + bx).toFixed(2)}, ${(torsoPivotY + by).toFixed(2)}) rotate(${pose.torsoRot.toFixed(2)}) scale(1, ${pose.torsoScaleY.toFixed(3)}) translate(${(-torsoPivotX).toFixed(2)}, ${(-torsoPivotY).toFixed(2)})">
      ${!pose.armL.inFront ? armLSvg : ''}
      ${!pose.armR.inFront ? armRSvg : ''}
      <image href="${uris.torso}" x="0" y="0" width="260" height="320"/>
      ${pose.armL.inFront ? armLSvg : ''}
      ${pose.armR.inFront ? armRSvg : ''}
    </g>

    <!-- Front Head (Hair + Expression + Bangs) -->
    <g transform="translate(${headPivotX.toFixed(2)}, ${headPivotY.toFixed(2)}) rotate(${totalHeadRot.toFixed(2)})">
      <image href="${uris.head}" x="${headImgX.toFixed(2)}" y="${headImgY.toFixed(2)}" width="${headW.toFixed(2)}" height="${headH.toFixed(2)}"/>
      <image href="${uris.face}" x="${headImgX.toFixed(2)}" y="${headImgY.toFixed(2)}" width="${headW.toFixed(2)}" height="${headH.toFixed(2)}"/>
      <image href="${uris.bangs}" x="${headImgX.toFixed(2)}" y="${headImgY.toFixed(2)}" width="${headW.toFixed(2)}" height="${headH.toFixed(2)}"/>
    </g>
  </svg>`;
}

async function main() {
  const rigMeta = JSON.parse(fs.readFileSync(path.join(RIG_DIR, 'rig-meta.json'), 'utf8'));

  const DEFAULTS = {
    male: { hair: 'messy', face: 'happy', runFace: 'excited', outfit: 'casual', shoe: 'sneakers' },
    female: { hair: 'ponytail', face: 'happy', runFace: 'excited', outfit: 'casual', shoe: 'pink-sneakers' },
  };

  const EXERCISES = [
    { id: 'standing', frames: 14, delayMs: 80 },
    { id: 'walking', frames: 16, delayMs: 55 },
    { id: 'running', frames: 16, delayMs: 42 },
    { id: 'jumping', frames: 16, delayMs: 55 },
    { id: 'stretching', frames: 16, delayMs: 70 },
  ];

  const auditComposites = [];
  let auditRow = 0;

  for (const gender of ['male', 'female']) {
    const d = DEFAULTS[gender];
    const key = `${d.outfit}-healthy`;
    const m = rigMeta[gender][key];
    const subDir = path.join(RIG_DIR, gender, 'outfits', key);

    const baseUris = {
      backHair: fileToDataUri(path.join(RIG_DIR, gender, 'back-hairs', `${d.hair}.png`)),
      head: fileToDataUri(path.join(RIG_DIR, gender, 'heads', `${d.hair}.png`)),
      bangs: fileToDataUri(path.join(RIG_DIR, gender, 'bangs', `${d.hair}.png`)),
      faceHappy: fileToDataUri(path.join(RIG_DIR, gender, 'faces', `${d.face}.png`)),
      faceExcited: fileToDataUri(path.join(RIG_DIR, gender, 'faces', `${d.runFace}.png`)),
      torso: fileToDataUri(path.join(subDir, 'torso.png')),
      armL: fileToDataUri(path.join(subDir, 'arm-left.png')),
      armR: fileToDataUri(path.join(subDir, 'arm-right.png')),
      legL: fileToDataUri(path.join(subDir, 'leg-left.png')),
      legR: fileToDataUri(path.join(subDir, 'leg-right.png')),
      shoeL: fileToDataUri(path.join(RIG_DIR, gender, 'shoes', `${d.shoe}-left.png`)),
      shoeR: fileToDataUri(path.join(RIG_DIR, gender, 'shoes', `${d.shoe}-right.png`)),
    };

    for (const ex of EXERCISES) {
      const CW = 260;
      const CH = 356;
      const N = ex.frames;
      const strip = Buffer.alloc(CW * CH * N * 4);
      const uris = {
        ...baseUris,
        face: ex.id === 'running' || ex.id === 'jumping' ? baseUris.faceExcited : baseUris.faceHappy,
      };

      for (let f = 0; f < N; f++) {
        const t = f / N;
        const pose = evaluateFrontExercisePose(ex.id, t);
        const svg = renderFrontFrameSvg(m, uris, pose);
        const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        data.copy(strip, f * CW * CH * 4);

        if (ex.id !== 'standing' && f % 2 === 0) {
          const thumb = await sharp(data, { raw: { width: CW, height: CH, channels: 4 } })
            .resize(110, 148, { fit: 'inside' })
            .png()
            .toBuffer();
          auditComposites.push({
            input: thumb,
            left: (f / 2) * 116 + 3,
            top: auditRow * 154 + 3,
          });
        }
      }

      if (ex.id !== 'standing') auditRow++;

      const outGif = path.join(CHAR_DIR, gender, 'exercises', `${ex.id}.gif`);
      await sharp(strip, { raw: { width: CW, height: CH * N, channels: 4, pageHeight: CH } })
        .gif({ loop: 0, delay: Array(N).fill(ex.delayMs) })
        .toFile(outGif);

      console.log(`Generated front-facing ${path.relative(CHAR_DIR, outGif)} (${N} frames)`);
    }
  }

  await sharp({
    create: { width: 8 * 116, height: auditRow * 154, channels: 4, background: { r: 222, g: 238, b: 252, alpha: 1 } },
  })
    .composite(auditComposites)
    .png()
    .toFile(path.join(SCRATCH_DIR, 'audit-6-front-exercises.png'));

  console.log('Saved audit-6-front-exercises.png!');
}

main().catch((e) => { console.error(e); process.exit(1); });
