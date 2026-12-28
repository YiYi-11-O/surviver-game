import { useEffect, useRef } from 'react';

export type FighterKind = 'knife' | 'boss' | 'brute';
export type ArenaEnemyPose =
  | 'idle'
  | 'enter'
  | 'windup'
  | 'strike'
  | 'parried'
  | 'stagger'
  | 'hit'
  | 'recover'
  | 'down';

export type ArenaPlayerPose =
  | 'idle'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'heavy'
  | 'block'
  | 'parry'
  | 'dodge'
  | 'hit'
  | 'heal'
  | 'sweep'
  | 'flying_kick'
  | 'duck';

export interface ArenaPopup {
  id: number;
  text: string;
  color: string;
  target: 'player' | 'enemy' | 'center';
}

export interface CombatArenaState {
  enemyKind: FighterKind;
  enemyName: string;
  enemyPose: ArenaEnemyPose;
  enemyMoveName: string;
  windupProgress: number; // 0..1
  playerPose: ArenaPlayerPose;
  playerName: string;
  monochrome?: boolean;
  flash?: 'none' | 'hit' | 'parry' | 'miss';
  enemyHpRatio?: number;
  playerHpRatio?: number;
  popup?: ArenaPopup | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'dust' | 'ring' | 'slash';
  angle?: number;
}

interface FloatingLabel {
  id: number;
  text: string;
  color: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface CombatArenaCanvasProps {
  state: CombatArenaState;
  height?: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function drawGroundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.45) {
  ctx.save();
  ctx.fillStyle = `rgba(5, 7, 6, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  color: string,
  outline = '#0b0e0d',
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outline;
  ctx.lineWidth = width + 3.2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawProtagonist(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  pose: ArenaPlayerPose,
  poseAge: number,
  time: number,
  ghost: boolean,
) {
  const breath = Math.sin(time * 3.6) * 2.2;
  let offsetX = 0;
  let offsetY = 0;
  let lean = 0.08;
  let crouch = 0;
  let weaponAngle = -0.35;
  let leftLegX = -16;
  let leftLegY = 0;
  let rightLegX = 14;
  let rightLegY = 0;
  let armFwdX = 28;
  let armFwdY = -8;
  let armBackX = -12;
  let armBackY = 2;

  const p = clamp(poseAge / 0.28, 0, 1);
  const swing = Math.sin(p * Math.PI);

  if (pose === 'idle') {
    offsetY = breath * 0.6;
    weaponAngle = -0.45 + Math.sin(time * 3.1) * 0.05;
  } else if (pose === 'attack1') {
    offsetX = swing * 82;
    lean = 0.34 * swing;
    armFwdX = lerp(22, 46, swing);
    armFwdY = lerp(-18, 4, swing);
    weaponAngle = lerp(-1.35, 0.55, p);
  } else if (pose === 'attack2') {
    offsetX = swing * 96;
    lean = 0.38 * swing;
    armFwdX = lerp(38, 48, swing);
    armFwdY = lerp(16, -24, swing);
    weaponAngle = lerp(1.1, -1.25, p);
  } else if (pose === 'attack3') {
    offsetX = swing * 124;
    lean = 0.48 * swing;
    crouch = 8 * swing;
    armFwdX = lerp(10, 56, swing);
    armFwdY = -8;
    weaponAngle = 0.04;
  } else if (pose === 'heavy') {
    offsetX = swing * 138;
    offsetY = -Math.sin(p * Math.PI) * 26;
    lean = lerp(-0.22, 0.56, p);
    armFwdX = lerp(-6, 52, p);
    armFwdY = lerp(-44, 18, p);
    weaponAngle = lerp(-2.25, 0.85, p);
  } else if (pose === 'block') {
    lean = -0.06;
    crouch = 10;
    armFwdX = 28;
    armFwdY = -20;
    weaponAngle = -1.45;
  } else if (pose === 'parry') {
    offsetX = 18 * swing;
    lean = 0.14;
    armFwdX = 36;
    armFwdY = -26;
    weaponAngle = -1.1;
  } else if (pose === 'dodge') {
    offsetX = -Math.sin(p * Math.PI) * 62;
    crouch = 26 * swing;
    lean = -0.45 * swing;
    leftLegX = -26;
    rightLegX = 22;
    weaponAngle = -0.8;
  } else if (pose === 'hit') {
    offsetX = -swing * 34;
    lean = -0.35 * swing;
    armFwdX = 8;
    weaponAngle = 0.4;
  } else if (pose === 'heal') {
    crouch = 6;
    armFwdX = 14;
    armFwdY = -18;
    weaponAngle = 0.9;
  } else if (pose === 'sweep') {
    offsetX = swing * 116;
    crouch = 34;
    lean = -0.32;
    rightLegX = 58 * Math.max(0.4, swing);
    rightLegY = -8;
    leftLegX = -18;
    armBackX = -28;
    weaponAngle = -0.9;
  } else if (pose === 'flying_kick') {
    offsetX = swing * 136;
    offsetY = -Math.sin(p * Math.PI) * 64 - 16;
    lean = -0.42;
    rightLegX = 54;
    rightLegY = -18;
    leftLegX = -24;
    leftLegY = 8;
    armFwdX = 18;
    armFwdY = -24;
    weaponAngle = -1.6;
  } else if (pose === 'duck') {
    crouch = 32;
    lean = 0.25;
    armFwdX = 26;
    armFwdY = -14;
    weaponAngle = -1.2;
  }

  const x = baseX + offsetX;
  const y = baseY + offsetY;
  const hipY = y - 50 + crouch;
  const shoulderY = hipY - 46 + breath * 0.4;
  const shoulderX = x + Math.sin(lean) * 26;
  const headX = shoulderX + Math.sin(lean) * 14;
  const headY = shoulderY - 22;

  ctx.save();
  if (ghost) ctx.globalAlpha = 0.86;

  drawGroundShadow(ctx, x, baseY + 4, 34 - offsetY * -0.1, 9, ghost ? 0.25 : 0.48);

  // Backpack
  ctx.save();
  ctx.translate(shoulderX - 18, shoulderY + 12);
  ctx.rotate(lean - 0.1);
  ctx.fillStyle = ghost ? '#4f5654' : '#3d4537';
  ctx.strokeStyle = '#0e1110';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-14, -12, 22, 34, 6);
  ctx.fill();
  ctx.stroke();
  // Strap/bedroll
  ctx.fillStyle = ghost ? '#7b807d' : '#6c5a44';
  ctx.fillRect(-13, -17, 20, 7);
  ctx.restore();

  // Legs
  drawLimb(ctx, x - 6, hipY, x + leftLegX, y + leftLegY - 12, 13, ghost ? '#393e3d' : '#2a2e2c');
  drawLimb(ctx, x + 6, hipY, x + rightLegX, y + rightLegY - 10, 14, ghost ? '#4a504e' : '#343a36');
  // Boots
  ctx.fillStyle = '#181918';
  ctx.beginPath();
  ctx.roundRect(x + leftLegX - 8, y + leftLegY - 12, 20, 12, 4);
  ctx.roundRect(x + rightLegX - 6, y + rightLegY - 11, 22, 12, 4);
  ctx.fill();

  // Back arm
  drawLimb(ctx, shoulderX - 4, shoulderY + 6, shoulderX + armBackX, shoulderY + 24 + armBackY, 10, ghost ? '#525957' : '#4a5241');

  // Torso jacket
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 16, hipY + 4);
  ctx.lineTo(x + 17, hipY + 4);
  ctx.lineTo(shoulderX + 19, shoulderY);
  ctx.lineTo(shoulderX - 18, shoulderY);
  ctx.closePath();
  const coatGrad = ctx.createLinearGradient(shoulderX - 18, shoulderY, x + 18, hipY);
  coatGrad.addColorStop(0, ghost ? '#7f8784' : '#656c54');
  coatGrad.addColorStop(1, ghost ? '#3c4240' : '#3d4234');
  ctx.fillStyle = coatGrad;
  ctx.strokeStyle = '#0c0f0e';
  ctx.lineWidth = 2.6;
  ctx.fill();
  ctx.stroke();

  // Scarf accent
  ctx.fillStyle = ghost ? '#b5b8b4' : '#c46838';
  ctx.beginPath();
  ctx.roundRect(shoulderX - 12, shoulderY - 6, 26, 9, 4);
  ctx.fill();
  ctx.restore();

  // Head
  ctx.fillStyle = ghost ? '#b9bebc' : '#d1b395';
  ctx.strokeStyle = '#0c0f0e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(headX, headY, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Hair / hood silhouette
  ctx.fillStyle = ghost ? '#454a49' : '#262420';
  ctx.beginPath();
  ctx.arc(headX - 2, headY - 3, 13.5, Math.PI * 0.9, Math.PI * 2.08);
  ctx.fill();

  // Front arm + Weapon (tactical machete / steel blade)
  const handX = shoulderX + armFwdX;
  const handY = shoulderY + 14 + armFwdY;
  drawLimb(ctx, shoulderX + 6, shoulderY + 5, handX, handY, 10.5, ghost ? '#68706d' : '#58614b');

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(weaponAngle);
  // Handle
  ctx.fillStyle = '#2c221b';
  ctx.fillRect(-10, -3.5, 16, 7);
  // Guard
  ctx.fillStyle = '#8d877a';
  ctx.fillRect(5, -8, 4, 16);
  // Blade
  const bladeGrad = ctx.createLinearGradient(8, -5, 64, 5);
  bladeGrad.addColorStop(0, ghost ? '#d7dbda' : '#b8c0bc');
  bladeGrad.addColorStop(1, ghost ? '#f5f7f6' : '#e6ebe8');
  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = '#111514';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(9, -4);
  ctx.lineTo(54, -4);
  ctx.lineTo(66, 0);
  ctx.lineTo(50, 5.5);
  ctx.lineTo(9, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Slash arc for attacks
  if (pose === 'attack1' || pose === 'attack2' || pose === 'attack3' || pose === 'heavy') {
    ctx.save();
    ctx.translate(x + 48 + swing * 48, shoulderY + 10);
    ctx.globalAlpha = (1 - p * 0.72) * 0.9;
    ctx.strokeStyle = pose === 'heavy' ? '#ff9f4a' : '#f2c179';
    ctx.lineWidth = pose === 'heavy' ? 14 : 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (pose === 'attack2') {
      ctx.arc(0, 0, 56, 0.85, -1.05, true);
    } else if (pose === 'attack3') {
      ctx.moveTo(-36, 0);
      ctx.lineTo(94, -2);
    } else {
      ctx.arc(0, 0, pose === 'heavy' ? 68 : 56, -1.25, 0.85, false);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Block / Parry shield glint
  if (pose === 'block' || pose === 'parry') {
    ctx.save();
    ctx.strokeStyle = pose === 'parry' ? '#f7d86c' : '#8fd0e8';
    ctx.lineWidth = pose === 'parry' ? 4.5 : 3;
    ctx.globalAlpha = pose === 'parry' ? 0.95 : 0.7;
    ctx.beginPath();
    ctx.arc(handX + 12, handY - 6, pose === 'parry' ? 48 : 34, -1.05, 1.05);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawEnemyFighter(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  kind: FighterKind,
  pose: ArenaEnemyPose,
  poseAge: number,
  windupProgress: number,
  time: number,
  ghost: boolean,
) {
  const isBoss = kind === 'boss';
  const isBrute = kind === 'brute';
  const scale = isBoss ? 1.18 : isBrute ? 1.14 : 0.98;
  const breath = Math.sin(time * (isBoss ? 2.8 : 4.2) + 1.2) * 2.5;

  let offsetX = 0;
  let offsetY = 0;
  let lean = -0.1;
  let crouch = 0;
  let weaponAngle = Math.PI + 0.48;
  let armFwdX = -26;
  let armFwdY = -4;
  let downRot = 0;

  const p = clamp(poseAge / 0.28, 0, 1);
  const swing = Math.sin(p * Math.PI);

  if (pose === 'enter') {
    offsetX = (1 - clamp(poseAge / 0.55, 0, 1)) * 180;
    offsetY = Math.abs(Math.sin(poseAge * 14)) * -8;
  } else if (pose === 'idle' || pose === 'recover') {
    offsetY = breath * 0.7;
    weaponAngle = Math.PI + 0.42 + Math.sin(time * 3.1) * 0.06;
    if (pose === 'recover') {
      offsetX = 18 * (1 - p);
      lean = 0.2 * (1 - p);
    }
  } else if (pose === 'windup') {
    const wp = clamp(windupProgress, 0, 1);
    const tremor = wp > 0.65 ? Math.sin(time * 55) * 3.2 : 0;
    offsetX = 24 * wp + tremor;
    crouch = (isBrute ? 20 : 12) * wp;
    lean = lerp(-0.08, 0.38, wp); // lean back coiling up
    armFwdX = lerp(-24, 18, wp);
    armFwdY = lerp(-4, isBoss ? -52 : -22, wp);
    weaponAngle = isBoss
      ? lerp(Math.PI + 0.42, Math.PI + 1.68, wp) // high overhead windup
      : lerp(Math.PI + 0.42, -0.45, wp); // pulled back blade coil
  } else if (pose === 'strike') {
    offsetX = lerp(18, -148, Math.pow(p, 0.55));
    crouch = 8;
    lean = -0.52;
    armFwdX = -56;
    armFwdY = 6;
    weaponAngle = isBoss
      ? lerp(Math.PI + 1.5, Math.PI - 0.38, p)
      : lerp(-0.35, Math.PI - 0.14, p);
  } else if (pose === 'parried') {
    offsetX = 48 * swing + 18;
    lean = 0.42 * swing;
    armFwdX = -6;
    armFwdY = -36;
    weaponAngle = Math.PI + 1.45;
  } else if (pose === 'stagger') {
    offsetX = 26 + Math.sin(time * 9) * 5;
    crouch = 18;
    lean = 0.34;
    armFwdX = -10;
    armFwdY = 18;
    weaponAngle = Math.PI - 0.9;
  } else if (pose === 'hit') {
    offsetX = 34 * swing;
    lean = 0.32 * swing;
    armFwdX = -8;
    weaponAngle = Math.PI + 0.95;
  } else if (pose === 'down') {
    offsetX = 82;
    offsetY = 38;
    downRot = Math.PI * 0.44;
  }

  const x = baseX + offsetX;
  const y = baseY + offsetY;

  ctx.save();
  if (ghost) ctx.globalAlpha = 0.86;

  drawGroundShadow(ctx, x, baseY + 5, 38 * scale, 10, ghost ? 0.25 : 0.52);

  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (downRot) {
    ctx.rotate(downRot);
  }

  const hipY = -50 + crouch;
  const shoulderY = hipY - 46 + breath * 0.35;
  const shoulderX = Math.sin(lean) * 26;
  const headX = shoulderX + Math.sin(lean) * 13;
  const headY = shoulderY - 22;

  // Flowing tattered scarf for lean knife raider
  if (kind === 'knife') {
    ctx.save();
    ctx.fillStyle = ghost ? '#8c918e' : '#7b2a26';
    ctx.beginPath();
    ctx.moveTo(shoulderX + 8, shoulderY);
    const wave = Math.sin(time * 7.5) * 8;
    ctx.quadraticCurveTo(shoulderX + 34, shoulderY + 6 + wave, shoulderX + 54, shoulderY + 20 - wave * 0.5);
    ctx.quadraticCurveTo(shoulderX + 32, shoulderY + 24, shoulderX + 6, shoulderY + 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Legs
  const pantColor = ghost ? '#343837' : isBoss ? '#2a2220' : isBrute ? '#33302c' : '#26292a';
  drawLimb(ctx, -6, hipY, -16, -12, isBrute ? 17 : 13, pantColor);
  drawLimb(ctx, 8, hipY, 18, -10, isBrute ? 18 : 13, pantColor);
  ctx.fillStyle = '#141514';
  ctx.beginPath();
  ctx.roundRect(-26, -12, 22, 12, 4);
  ctx.roundRect(10, -11, 22, 11, 4);
  ctx.fill();

  // Back arm
  const torsoBase = ghost ? '#4a4f4d' : isBoss ? '#3b2421' : isBrute ? '#4a3f33' : '#333638';
  const torsoHi = ghost ? '#6d7370' : isBoss ? '#63332c' : isBrute ? '#6c5a44' : '#4a4e50';
  drawLimb(ctx, shoulderX + 6, shoulderY + 6, shoulderX + 20, shoulderY + 28, isBrute ? 14 : 10, torsoBase);

  // Torso
  const torsoW = isBrute ? 26 : isBoss ? 22 : 17;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-torsoW + 2, hipY + 4);
  ctx.lineTo(torsoW, hipY + 4);
  ctx.lineTo(shoulderX + torsoW + 3, shoulderY);
  ctx.lineTo(shoulderX - torsoW, shoulderY);
  ctx.closePath();
  const grad = ctx.createLinearGradient(shoulderX - torsoW, shoulderY, torsoW, hipY);
  grad.addColorStop(0, torsoHi);
  grad.addColorStop(1, torsoBase);
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#0a0d0c';
  ctx.lineWidth = 2.6;
  ctx.fill();
  ctx.stroke();

  // Raider armor details
  if (isBoss) {
    // Spiked scrap pauldron
    ctx.fillStyle = ghost ? '#7b807d' : '#584e46';
    ctx.beginPath();
    ctx.arc(shoulderX + 12, shoulderY + 4, 15, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Crossed chest strap
    ctx.strokeStyle = '#8b6a48';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 16, shoulderY + 2);
    ctx.lineTo(14, hipY);
    ctx.stroke();
  } else if (isBrute) {
    ctx.fillStyle = ghost ? '#606663' : '#3a322a';
    ctx.fillRect(shoulderX - 18, shoulderY + 4, 38, 22);
    ctx.strokeStyle = '#1b1612';
    ctx.strokeRect(shoulderX - 18, shoulderY + 4, 38, 22);
  }
  ctx.restore();

  // Head
  const skinColor = ghost ? '#a7acab' : '#be9c82';
  ctx.fillStyle = skinColor;
  ctx.strokeStyle = '#0b0e0d';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(headX, headY, isBrute ? 15 : 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (kind === 'knife') {
    // Dark bandana mask & hood
    ctx.fillStyle = ghost ? '#4b504e' : '#252627';
    ctx.beginPath();
    ctx.arc(headX + 2, headY - 3, 14.5, -Math.PI * 0.65, Math.PI * 0.55);
    ctx.fill();
    ctx.fillStyle = ghost ? '#6b706d' : '#4a1f1c';
    ctx.fillRect(headX - 13, headY + 1, 20, 10);
  } else if (isBoss) {
    // Bald scarred boss with menacing furrowed brow
    ctx.strokeStyle = '#6f2622';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(headX - 6, headY - 8);
    ctx.lineTo(headX + 2, headY + 4);
    ctx.stroke();
  }

  // Glowing angry eye glint during windup/strike
  if (pose === 'windup' || pose === 'strike') {
    ctx.fillStyle = pose === 'strike' ? '#ff4a4a' : windupProgress > 0.65 ? '#ff5544' : '#f5b041';
    ctx.beginPath();
    ctx.arc(headX - 6, headY - 1, 3.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front arm + Weapon
  const handX = shoulderX + armFwdX;
  const handY = shoulderY + 14 + armFwdY;
  drawLimb(ctx, shoulderX - 4, shoulderY + 5, handX, handY, isBrute ? 14 : 10.5, torsoHi);

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(weaponAngle);
  if (isBoss) {
    // Heavy rusted steel pipe with bolted collar
    ctx.fillStyle = ghost ? '#969c99' : '#6c6862';
    ctx.strokeStyle = '#0e1110';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-8, -5, 86, 10, 3);
    ctx.fill();
    ctx.stroke();
    // Weighted pipe end
    ctx.fillStyle = ghost ? '#b8bfbc' : '#964733';
    ctx.beginPath();
    ctx.roundRect(62, -9, 20, 18, 3);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'knife') {
    // Curved rusty hunting knife / machete
    ctx.fillStyle = '#2d231d';
    ctx.fillRect(-10, -3.5, 14, 7);
    ctx.fillStyle = ghost ? '#cfd4d2' : '#aab2b0';
    ctx.strokeStyle = '#121514';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, -3.5);
    ctx.lineTo(48, -6);
    ctx.lineTo(62, 0);
    ctx.lineTo(44, 5.5);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Brute wrapped fist / rebar knuckle
    ctx.fillStyle = ghost ? '#a0a6a3' : '#7b624b';
    ctx.strokeStyle = '#0e1110';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(6, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Enemy Windup Telegraph Ring (clearly shows exact parry timing!)
  if (pose === 'windup' && !ghost) {
    const wp = clamp(windupProgress, 0, 1);
    const radius = 56 - wp * 26;
    const isDanger = wp > 0.68;
    ctx.save();
    ctx.strokeStyle = isDanger ? '#ff3f3f' : '#f2b84b';
    ctx.lineWidth = isDanger ? 5 : 3.5;
    ctx.globalAlpha = 0.55 + wp * 0.45;
    ctx.beginPath();
    ctx.arc(handX, handY, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner bright crosshair flash right before strike!
    if (isDanger) {
      ctx.strokeStyle = '#ffe5b0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(handX - 18, handY);
      ctx.lineTo(handX + 18, handY);
      ctx.moveTo(handX, handY - 18);
      ctx.lineTo(handX, handY + 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Enemy Strike Slash Arc (mirrored cleanly toward the left/player)
  if (pose === 'strike') {
    ctx.save();
    ctx.translate(-52, shoulderY + 12);
    ctx.scale(-1, 1);
    ctx.globalAlpha = (1 - p * 0.65) * 0.92;
    ctx.strokeStyle = isBoss ? '#ff5540' : '#ff944d';
    ctx.lineWidth = isBoss ? 14 : 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, isBoss ? 68 : 54, -1.15, 0.88, false);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 232, 186, 0.72)';
    ctx.lineWidth = isBoss ? 4 : 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, isBoss ? 68 : 54, -1.0, 0.7, false);
    ctx.stroke();
    ctx.restore();
  }

  // Stagger dizzy stars
  if (pose === 'stagger') {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const ang = time * 5.2 + (i * Math.PI * 2) / 3;
      const sx = headX + Math.cos(ang) * 20;
      const sy = headY - 22 + Math.sin(ang) * 6;
      ctx.fillStyle = '#f5d26b';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

export function CombatArenaCanvas({ state, height = 228 }: CombatArenaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<CombatArenaState>(state);
  const prevPoseRef = useRef<{ enemy: ArenaEnemyPose; player: ArenaPlayerPose; popupId: number }>({
    enemy: state.enemyPose,
    player: state.playerPose,
    popupId: 0,
  });
  const animRef = useRef({
    enemyPoseStart: performance.now(),
    playerPoseStart: performance.now(),
    shake: 0,
    hitstop: 0,
    lastTs: performance.now(),
    particles: [] as Particle[],
    labels: [] as FloatingLabel[],
  });

  stateRef.current = state;

  // Spawn sparks / dust / screen shake / floating labels on pose transitions
  useEffect(() => {
    const now = performance.now();
    const prev = prevPoseRef.current;
    const anim = animRef.current;
    const w = 720;
    const floorY = height - 28;

    const pushBurst = (cx: number, cy: number, color: string, count: number, kind: 'spark' | 'dust', speed = 220) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.35 + Math.random() * 0.85);
        anim.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (kind === 'dust' ? 40 : 80),
          life: 0,
          maxLife: kind === 'dust' ? 0.48 + Math.random() * 0.25 : 0.34 + Math.random() * 0.2,
          size: kind === 'dust' ? 6 + Math.random() * 8 : 2 + Math.random() * 3.5,
          color,
          kind,
        });
      }
    };

    if (prev.enemy !== state.enemyPose) {
      anim.enemyPoseStart = now;
      if (state.enemyPose === 'strike') {
        anim.shake = Math.max(anim.shake, state.enemyKind === 'boss' ? 9 : 5);
        pushBurst(w * 0.56, floorY - 8, 'rgba(148,136,118,0.52)', 9, 'dust', 160);
      } else if (state.enemyPose === 'parried') {
        anim.shake = Math.max(anim.shake, 11);
        anim.hitstop = 0.08;
        anim.particles.push({
          x: w * 0.47,
          y: floorY - 86,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 0.34,
          size: 16,
          color: '#ffe384',
          kind: 'ring',
        });
        pushBurst(w * 0.47, floorY - 86, '#ffd86b', 22, 'spark', 320);
      } else if (state.enemyPose === 'hit' || state.enemyPose === 'stagger') {
        anim.shake = Math.max(anim.shake, 6);
        pushBurst(w * 0.62, floorY - 76, '#f29f4b', 12, 'spark', 230);
      } else if (state.enemyPose === 'down') {
        anim.shake = Math.max(anim.shake, 10);
        pushBurst(w * 0.66, floorY - 8, 'rgba(164,148,128,0.58)', 16, 'dust', 190);
      } else if (state.enemyPose === 'enter') {
        pushBurst(w * 0.78, floorY - 8, 'rgba(142,132,118,0.5)', 10, 'dust', 130);
      }
      prev.enemy = state.enemyPose;
    }

    if (prev.player !== state.playerPose) {
      anim.playerPoseStart = now;
      if (state.playerPose === 'hit') {
        anim.shake = Math.max(anim.shake, 12);
        anim.hitstop = 0.06;
        pushBurst(w * 0.33, floorY - 74, '#e05248', 14, 'spark', 240);
      } else if (state.playerPose === 'attack1' || state.playerPose === 'attack2' || state.playerPose === 'attack3') {
        pushBurst(w * 0.56, floorY - 74, '#f0b86e', 8, 'spark', 190);
      } else if (state.playerPose === 'heavy' || state.playerPose === 'flying_kick' || state.playerPose === 'sweep') {
        anim.shake = Math.max(anim.shake, 8);
        pushBurst(w * 0.58, floorY - 68, '#ff9c47', 16, 'spark', 260);
      } else if (state.playerPose === 'dodge') {
        pushBurst(w * 0.32, floorY - 8, 'rgba(148,136,118,0.48)', 8, 'dust', 150);
      }
      prev.player = state.playerPose;
    }

    if (state.popup && state.popup.id !== prev.popupId) {
      prev.popupId = state.popup.id;
      const lx = state.popup.target === 'player' ? w * 0.28 : state.popup.target === 'enemy' ? w * 0.59 : w * 0.5;
      anim.labels.push({
        id: state.popup.id,
        text: state.popup.text,
        color: state.popup.color,
        x: lx,
        y: floorY - 120,
        vy: -36,
        life: 0,
        maxLife: 0.95,
      });
    }
  }, [state.enemyPose, state.playerPose, state.popup, state.enemyKind, height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const LOGICAL_W = 720;
    const LOGICAL_H = height;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(LOGICAL_W * dpr);
      canvas.height = Math.round(LOGICAL_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    let raf = 0;
    const loop = (now: number) => {
      const anim = animRef.current;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - anim.lastTs) / 1000));
      anim.lastTs = now;
      const st = stateRef.current;
      const time = now * 0.001;

      if (anim.hitstop > 0) {
        anim.hitstop = Math.max(0, anim.hitstop - rawDt);
      }
      const dt = anim.hitstop > 0 ? rawDt * 0.15 : rawDt;

      // Decay shake
      anim.shake = Math.max(0, anim.shake - dt * 28);
      const sx = anim.shake > 0 ? (Math.random() - 0.5) * anim.shake * 1.4 : 0;
      const sy = anim.shake > 0 ? (Math.random() - 0.5) * anim.shake : 0;

      ctx.save();
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      ctx.translate(sx, sy);

      // Painted dusk highway sky & horizon backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      if (st.monochrome) {
        skyGrad.addColorStop(0, '#101212');
        skyGrad.addColorStop(0.65, '#2b2d2d');
        skyGrad.addColorStop(1, '#151717');
      } else {
        skyGrad.addColorStop(0, '#161c1a');
        skyGrad.addColorStop(0.56, '#393226');
        skyGrad.addColorStop(0.76, '#59422e');
        skyGrad.addColorStop(1, '#181a18');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);

      // Distant mountain silhouettes
      ctx.fillStyle = st.monochrome ? '#1d1f1f' : '#232622';
      ctx.beginPath();
      ctx.moveTo(-20, LOGICAL_H - 64);
      ctx.lineTo(120, LOGICAL_H - 118);
      ctx.lineTo(250, LOGICAL_H - 86);
      ctx.lineTo(410, LOGICAL_H - 134);
      ctx.lineTo(560, LOGICAL_H - 96);
      ctx.lineTo(LOGICAL_W + 20, LOGICAL_H - 122);
      ctx.lineTo(LOGICAL_W + 20, LOGICAL_H);
      ctx.lineTo(-20, LOGICAL_H);
      ctx.closePath();
      ctx.fill();

      // Asphalt highway arena floor
      const floorY = LOGICAL_H - 28;
      const roadGrad = ctx.createLinearGradient(0, floorY - 26, 0, LOGICAL_H);
      roadGrad.addColorStop(0, st.monochrome ? '#252727' : '#2b2d2a');
      roadGrad.addColorStop(1, st.monochrome ? '#111212' : '#131513');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(-20, floorY - 26, LOGICAL_W + 40, 64);

      // Guardrail & road center dashes
      ctx.strokeStyle = st.monochrome ? 'rgba(200,200,200,0.16)' : 'rgba(196,172,126,0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([28, 22]);
      ctx.beginPath();
      ctx.moveTo(0, floorY - 6);
      ctx.lineTo(LOGICAL_W, floorY - 6);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = st.monochrome ? '#3c3e3e' : '#4a453c';
      ctx.fillRect(-20, floorY - 46, LOGICAL_W + 40, 4);
      for (let gx = 40; gx < LOGICAL_W; gx += 120) {
        ctx.fillRect(gx, floorY - 46, 5, 22);
      }

      // Danger tint pulse during windup
      if (!st.monochrome && st.enemyPose === 'windup') {
        ctx.fillStyle = `rgba(180, 42, 32, ${(st.windupProgress * 0.16).toFixed(3)})`;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }
      if (st.flash === 'parry') {
        ctx.fillStyle = 'rgba(245, 210, 96, 0.16)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      } else if (st.flash === 'miss' || st.flash === 'hit') {
        ctx.fillStyle = 'rgba(196, 48, 40, 0.18)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // Enemy telegraph danger banner inside arena
      if (!st.monochrome && st.enemyPose === 'windup') {
        const label = st.enemyMoveName || '蓄力攻擊';
        ctx.save();
        ctx.font = '700 13px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = st.windupProgress > 0.65 ? '#ff695e' : '#f2c166';
        ctx.fillText(`▲ ${label}`, LOGICAL_W * 0.72, 24);
        ctx.restore();
      }

      // Draw fighters
      const playerAge = (now - anim.playerPoseStart) / 1000;
      const enemyAge = (now - anim.enemyPoseStart) / 1000;

      drawProtagonist(ctx, LOGICAL_W * 0.28, floorY, st.playerPose, playerAge, time, !!st.monochrome);
      drawEnemyFighter(
        ctx,
        LOGICAL_W * 0.72,
        floorY,
        st.enemyKind,
        st.enemyPose,
        enemyAge,
        st.windupProgress,
        time,
        !!st.monochrome,
      );

      // Nameplates tucked neatly near feet
      ctx.save();
      ctx.font = '600 11px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = st.monochrome ? 'rgba(220,220,220,0.75)' : '#b8d4bc';
      ctx.fillText(st.playerName || '林默', LOGICAL_W * 0.28, LOGICAL_H - 7);
      ctx.fillStyle = st.monochrome ? 'rgba(220,220,220,0.75)' : '#e89d8a';
      ctx.fillText(st.enemyName, LOGICAL_W * 0.72, LOGICAL_H - 7);
      ctx.restore();

      // Update & draw particles
      const aliveParticles: Particle[] = [];
      for (const pt of anim.particles) {
        pt.life += dt;
        if (pt.life >= pt.maxLife) continue;
        const ratio = pt.life / pt.maxLife;
        if (pt.kind === 'ring') {
          ctx.save();
          ctx.strokeStyle = pt.color;
          ctx.globalAlpha = 1 - ratio;
          ctx.lineWidth = Math.max(1, 6 * (1 - ratio));
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size + ratio * 74, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (pt.kind === 'dust') {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vx *= 0.92;
          ctx.save();
          ctx.fillStyle = pt.color;
          ctx.globalAlpha = (1 - ratio) * 0.65;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1 + ratio * 0.9), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vy += 420 * dt;
          ctx.save();
          ctx.fillStyle = pt.color;
          ctx.globalAlpha = 1 - ratio;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1 - ratio * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        aliveParticles.push(pt);
      }
      anim.particles = aliveParticles;

      // Update & draw floating combat popups
      const aliveLabels: FloatingLabel[] = [];
      for (const lbl of anim.labels) {
        lbl.life += dt;
        if (lbl.life >= lbl.maxLife) continue;
        lbl.y += lbl.vy * dt;
        lbl.vy *= 0.94;
        const alpha = 1 - Math.pow(lbl.life / lbl.maxLife, 1.8);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 15px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,12,11,0.9)';
        ctx.strokeText(lbl.text, lbl.x, lbl.y);
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, lbl.x, lbl.y);
        ctx.restore();
        aliveLabels.push(lbl);
      }
      anim.labels = aliveLabels;

      // Monochrome foresight label
      if (st.monochrome) {
        ctx.save();
        ctx.font = '700 12px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(240,240,240,0.85)';
        ctx.fillText('【未來視預演】', LOGICAL_W / 2, 22);
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [height]);

  return (
    <div className="relative w-full overflow-hidden rounded-md border border-[rgba(148,140,122,0.34)] bg-[#111514] shadow-inner">
      <canvas
        ref={canvasRef}
        className="block w-full h-auto"
        style={{ aspectRatio: `720 / ${height}` }}
        aria-label={`戰鬥舞台：${state.playerName} 對戰 ${state.enemyName}`}
      />
    </div>
  );
}
