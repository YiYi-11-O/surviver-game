import { useEffect, useRef, type ReactNode } from 'react';

export type PlayerPose =
  | 'idle'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'heavy'
  | 'block'
  | 'parry'
  | 'dodge'
  | 'sweep'
  | 'kick'
  | 'duck'
  | 'hit'
  | 'heal';

export type EnemyKind = 'knife' | 'boss' | 'bruiser';

export type EnemyPose =
  | 'idle'
  | 'windup'
  | 'strike'
  | 'stagger'
  | 'hit'
  | 'recover'
  | 'defeated';

export type VfxKind = 'none' | 'slash' | 'heavy' | 'parry' | 'dodge' | 'hit' | 'heal' | 'counter' | 'finisher';

export interface CombatStageProps {
  backdropSrc: string;
  monochrome?: boolean;
  shakeKey?: number;
  playerPose: PlayerPose;
  enemyKind: EnemyKind;
  enemyPose: EnemyPose;
  enemyLabel: string;
  playerLabel?: string;
  enemyEnraged?: boolean;
  comboCount?: number;
  windupProgress?: number; // 0..1 when enemy winding up
  inParrySweetSpot?: boolean;
  vfx?: { kind: VfxKind; id: number } | null;
  callout?: { text: string; color: string; id: number } | null;
  overlayPrompt?: ReactNode;
  speedBadge?: string;
  className?: string;
}

function PlayerFigure({ pose }: { pose: PlayerPose }) {
  let tx = 0;
  let ty = 0;
  let rot = 0;
  let scaleX = 1;
  let weaponRot = -18;
  let weaponTx = 0;
  let weaponTy = 0;
  let shieldOn = false;
  let scarfWhip = 0;
  let flashFill = '#222825';
  let rim = '#dfb074';

  switch (pose) {
    case 'attack1':
      tx = 46;
      rot = 9;
      weaponRot = 58;
      weaponTx = 14;
      weaponTy = -8;
      scarfWhip = -14;
      break;
    case 'attack2':
      tx = 56;
      rot = -5;
      weaponRot = -55;
      weaponTx = 18;
      weaponTy = -22;
      scarfWhip = -18;
      break;
    case 'attack3':
    case 'heavy':
      tx = 68;
      rot = 14;
      weaponRot = 74;
      weaponTx = 26;
      weaponTy = 4;
      scarfWhip = -24;
      rim = '#f3e4cf';
      break;
    case 'block':
      tx = -6;
      rot = -5;
      weaponRot = -72;
      weaponTx = 10;
      weaponTy = -10;
      shieldOn = true;
      rim = '#7fb4c7';
      break;
    case 'parry':
      tx = 22;
      rot = 6;
      weaponRot = -42;
      weaponTx = 20;
      weaponTy = -22;
      shieldOn = true;
      rim = '#ffe69a';
      break;
    case 'dodge':
      tx = -34;
      ty = 12;
      rot = -18;
      scarfWhip = 16;
      rim = '#7fb4c7';
      break;
    case 'sweep':
      tx = 44;
      ty = 26;
      rot = 18;
      weaponRot = 85;
      scarfWhip = -20;
      break;
    case 'kick':
      tx = 54;
      ty = -18;
      rot = -14;
      weaponRot = -35;
      scarfWhip = -24;
      break;
    case 'duck':
      tx = -8;
      ty = 28;
      rot = 10;
      weaponRot = 20;
      break;
    case 'hit':
      tx = -24;
      rot = -14;
      flashFill = '#4b1717';
      rim = '#e06c65';
      break;
    case 'heal':
      tx = -8;
      ty = -4;
      rim = '#7ab587';
      break;
    default:
      break;
  }

  return (
    <g
      style={{
        transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg) scaleX(${scaleX})`,
        transformOrigin: '140px 180px',
        transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Flowing wasteland scarf */}
      <path
        d={`M132 76 Q${100 + scarfWhip} 82 ${76 + scarfWhip} 94 Q${96 + scarfWhip} 102 128 88 Z`}
        fill="#a04e26"
        stroke={rim}
        strokeWidth="1.2"
        opacity="0.92"
      />
      {/* Legs */}
      <path
        d={
          pose === 'kick'
            ? 'M130 144 L120 202 L134 202 L144 150 L196 122 L190 108 Z'
            : pose === 'sweep'
              ? 'M126 154 L106 196 L124 200 L146 164 L208 188 L206 174 Z'
              : 'M126 144 L112 204 L128 204 L141 154 L154 204 L170 204 L154 142 Z'
        }
        fill="#1a1e1c"
        stroke={rim}
        strokeWidth="1.3"
      />
      {/* Coat / Torso */}
      <path
        d="M114 82 Q138 72 162 84 L170 150 Q140 162 110 148 Z"
        fill={flashFill}
        stroke={rim}
        strokeWidth="1.6"
      />
      {/* Backpack silhouette */}
      <rect x="96" y="88" width="22" height="44" rx="5" fill="#2d261f" stroke="#7d5938" strokeWidth="1.2" />
      {/* Hooded head */}
      <ellipse cx="140" cy="61" rx="18" ry="20" fill={flashFill} stroke={rim} strokeWidth="1.6" />
      <path d="M124 58 Q140 44 156 58 L153 69 Q140 62 127 68 Z" fill="#111514" />
      {/* Determined glowing eyes */}
      <circle cx="148" cy="59" r="2.2" fill={pose === 'parry' ? '#ffe69a' : '#e8c99f'} />
      {/* Weapon arm + steel blade/pipe */}
      <g
        style={{
          transform: `translate(${weaponTx}px, ${weaponTy}px) rotate(${weaponRot}deg)`,
          transformOrigin: '154px 104px',
          transition: 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <path d="M150 96 L186 106 L182 118 L146 108 Z" fill="#29302c" stroke={rim} strokeWidth="1.2" />
        {/* Blade / crowbar */}
        <path
          d="M180 108 L244 88 L250 94 L184 116 Z"
          fill={pose === 'heavy' || pose === 'attack3' ? '#f3e4cf' : '#c6c1b4'}
          stroke="#404642"
          strokeWidth="1.2"
        />
        <line x1="184" y1="112" x2="246" y2="91" stroke="#fff6e4" strokeWidth="1.3" opacity="0.7" />
      </g>
      {/* Guard / Parry arc */}
      {shieldOn && (
        <path
          d="M186 68 Q214 114 184 166"
          fill="none"
          stroke={pose === 'parry' ? '#ffe69a' : '#7fb4c7'}
          strokeWidth={pose === 'parry' ? 6 : 3.5}
          strokeLinecap="round"
          opacity={pose === 'parry' ? 0.95 : 0.72}
        />
      )}
    </g>
  );
}

function EnemyFigure({
  kind,
  pose,
  windupProgress,
  inParrySweetSpot,
}: {
  kind: EnemyKind;
  pose: EnemyPose;
  windupProgress: number;
  inParrySweetSpot: boolean;
}) {
  let tx = 0;
  let ty = 0;
  let rot = 0;
  let weaponRot = 12;
  let fill = kind === 'boss' ? '#241b19' : kind === 'bruiser' ? '#261f1a' : '#1f2321';
  let rim = '#c97848';

  if (pose === 'windup') {
    tx = 22 * windupProgress;
    ty = -8 * windupProgress;
    rot = 12 * windupProgress;
    weaponRot = 58 + 38 * windupProgress;
    rim = inParrySweetSpot ? '#ffe69a' : '#e06c65';
  } else if (pose === 'strike') {
    tx = -64;
    rot = -14;
    weaponRot = -68;
    rim = '#ff6b6b';
  } else if (pose === 'stagger') {
    tx = 32;
    ty = 12;
    rot = 18;
    weaponRot = 95;
    rim = '#d9be75';
  } else if (pose === 'hit') {
    tx = 26;
    rot = 12;
    fill = '#591a1a';
    rim = '#f0d5d3';
  } else if (pose === 'recover') {
    tx = 18;
    rot = 6;
    weaponRot = 42;
    rim = '#9aa09a';
  } else if (pose === 'defeated') {
    tx = 44;
    ty = 64;
    rot = 74;
    fill = '#1a1514';
    rim = '#565d57';
  }

  const isBoss = kind === 'boss';
  const isBruiser = kind === 'bruiser';
  const bodyScale = isBoss ? 1.12 : isBruiser ? 1.06 : 0.96;

  return (
    <g
      style={{
        transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${bodyScale})`,
        transformOrigin: '430px 185px',
        transition:
          pose === 'windup'
            ? 'transform 60ms linear'
            : 'transform 170ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Legs */}
      <path
        d={
          isBoss
            ? 'M402 138 L392 204 L414 204 L424 148 L442 204 L464 204 L452 136 Z'
            : 'M410 144 L400 204 L418 204 L428 152 L440 204 L456 204 L444 142 Z'
        }
        fill="#151716"
        stroke={rim}
        strokeWidth="1.3"
      />
      {/* Torso */}
      {isBoss ? (
        <>
          <path
            d="M388 74 Q428 60 468 78 L462 146 Q426 156 394 144 Z"
            fill={fill}
            stroke={rim}
            strokeWidth="1.9"
          />
          {/* Rusted shoulder pauldron */}
          <path d="M386 78 Q396 58 416 74 L404 98 Z" fill="#5e3422" stroke={rim} strokeWidth="1.4" />
        </>
      ) : isBruiser ? (
        <path
          d="M384 78 Q428 62 470 84 L466 152 Q426 164 388 150 Z"
          fill={fill}
          stroke={rim}
          strokeWidth="1.8"
        />
      ) : (
        <path
          d="M402 82 Q428 74 452 84 L448 148 Q426 154 406 146 Z"
          fill={fill}
          stroke={rim}
          strokeWidth="1.5"
        />
      )}
      {/* Head */}
      <ellipse
        cx="426"
        cy="56"
        rx={isBoss ? 19 : 16}
        ry={isBoss ? 21 : 18}
        fill={isBoss ? '#3b2c25' : fill}
        stroke={rim}
        strokeWidth="1.6"
      />
      {/* Raider goggles / bandana */}
      {kind === 'knife' ? (
        <path d="M410 56 Q426 62 442 56 L440 68 Q426 72 412 67 Z" fill="#7d3a1a" />
      ) : (
        <path d="M408 46 L444 48 L442 56 L410 54 Z" fill="#171717" opacity="0.6" />
      )}
      {/* Hostile eye glint */}
      <circle
        cx="417"
        cy="54"
        r={pose === 'windup' ? 3.2 : 2.3}
        fill={inParrySweetSpot ? '#ffe69a' : pose === 'stagger' ? '#d9be75' : '#ff5555'}
      />
      {/* Weapon Arm */}
      <g
        style={{
          transform: `rotate(${weaponRot}deg)`,
          transformOrigin: '404px 104px',
          transition: pose === 'windup' ? 'transform 60ms linear' : 'transform 140ms ease-out',
        }}
      >
        <path d="M408 98 L372 106 L376 118 L412 110 Z" fill="#2a2422" stroke={rim} strokeWidth="1.2" />
        {isBoss ? (
          /* Heavy rebar steel pipe */
          <>
            <rect
              x="294"
              y="98"
              width="86"
              height="10"
              rx="3"
              fill="#6a655e"
              stroke={inParrySweetSpot ? '#ffe69a' : '#262320'}
              strokeWidth="1.5"
            />
            <rect x="292" y="96" width="16" height="14" rx="2" fill="#9c4c2f" />
          </>
        ) : isBruiser ? (
          /* Spiked club */
          <>
            <rect x="306" y="96" width="72" height="13" rx="5" fill="#4f3527" stroke={rim} strokeWidth="1.2" />
            <polygon points="312,96 316,84 322,96" fill="#cfc9bc" />
            <polygon points="326,96 331,82 336,96" fill="#cfc9bc" />
          </>
        ) : (
          /* Long survival blade */
          <>
            <path
              d="M378 106 L312 88 L322 100 L376 114 Z"
              fill="#d5d0c4"
              stroke={inParrySweetSpot ? '#ffe69a' : '#434845'}
              strokeWidth="1.4"
            />
            <line x1="316" y1="90" x2="374" y2="108" stroke="#fff7e2" strokeWidth="1.3" opacity="0.85" />
          </>
        )}
        {/* Danger glint star on tip during windup */}
        {pose === 'windup' && (
          <g transform={`translate(${isBoss ? 298 : 316}, ${isBoss ? 102 : 92})`}>
            <circle
              r={4 + windupProgress * 9}
              fill={inParrySweetSpot ? 'rgba(255,230,154,0.42)' : 'rgba(235,70,70,0.34)'}
            />
            <path
              d="M0,-14 L3,-3 L14,0 L3,3 L0,14 L-3,3 L-14,0 L-3,-3 Z"
              fill={inParrySweetSpot ? '#fff3b0' : '#ff6b6b'}
              opacity={0.4 + windupProgress * 0.6}
            />
          </g>
        )}
      </g>
      {/* Stagger stars */}
      {pose === 'stagger' && (
        <g transform="translate(426, 26)">
          <circle cx="-18" cy="2" r="3" fill="#ffe69a" />
          <circle cx="0" cy="-6" r="3.5" fill="#d9be75" />
          <circle cx="18" cy="2" r="3" fill="#ffe69a" />
        </g>
      )}
    </g>
  );
}

export function CombatStage({
  backdropSrc,
  monochrome = false,
  shakeKey = 0,
  playerPose,
  enemyKind,
  enemyPose,
  enemyLabel,
  playerLabel = '主角',
  enemyEnraged = false,
  comboCount = 0,
  windupProgress = 0,
  inParrySweetSpot = false,
  vfx,
  callout,
  overlayPrompt,
  speedBadge,
  className = '',
}: CombatStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Trigger shake via class reflow so the DOM, backdrop <img>, and SVG pose transitions stay mounted
  useEffect(() => {
    if (!shakeKey || !stageRef.current) return;
    const el = stageRef.current;
    el.classList.remove('animate-combat-shake');
    void el.offsetWidth;
    el.classList.add('animate-combat-shake');
  }, [shakeKey]);

  // Contracting timing ring radius during enemy windup
  const targetRadius = 24;
  const outerRadius = 24 + (1 - Math.max(0, Math.min(1, windupProgress))) * 58;

  return (
    <div
      ref={stageRef}
      className={`relative w-full overflow-hidden rounded-lg border border-[rgba(148,140,122,0.42)] bg-[#0b0d0c] shadow-[0_12px_36px_rgba(0,0,0,0.65)] ${className}`}
    >
      {/* Painted Combat Arena Backdrop */}
      <img
        src={backdropSrc}
        alt=""
        aria-hidden="true"
        className="w-full h-full object-cover object-center select-none pointer-events-none transition-all duration-300"
        style={{
          filter: monochrome
            ? 'grayscale(1) contrast(1.42) brightness(0.76)'
            : 'contrast(1.08) saturate(0.84) brightness(0.78)',
        }}
      />

      {/* Atmospheric vignette + campfire glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: monochrome
            ? 'radial-gradient(ellipse 75% 75% at 50% 60%, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.62) 100%)'
            : 'radial-gradient(ellipse 68% 60% at 50% 72%, rgba(224,132,68,0.22) 0%, rgba(14,17,16,0.16) 45%, rgba(8,10,9,0.72) 100%)',
        }}
      />

      {/* Ground haze horizon */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />

      {/* Top Labels inside Stage */}
      <div className="pointer-events-none absolute top-2.5 inset-x-3 flex items-center justify-between gap-2 text-[11px] font-bold tracking-wide">
        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded bg-black/65 border border-[rgba(148,140,122,0.3)] text-emerald-200">
            {playerLabel}
          </span>
          {comboCount >= 2 && (
            <span className="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/70 text-amber-200 font-mono-num">
              {comboCount} 連擊
            </span>
          )}
        </div>
        {speedBadge && (
          <span className="px-2.5 py-0.5 rounded bg-black/75 border border-amber-500/40 text-amber-300 font-mono-num">
            {speedBadge}
          </span>
        )}
        <span
          className={`px-2 py-0.5 rounded bg-black/65 border ${
            enemyEnraged
              ? 'border-red-400/80 text-red-100 bg-red-950/75'
              : 'border-red-500/35 text-red-200'
          }`}
        >
          {enemyEnraged ? `${enemyLabel} · 狂暴` : enemyLabel}
        </span>
      </div>

      {/* Live Animated Fighters SVG Layer */}
      <svg
        viewBox="0 0 560 225"
        preserveAspectRatio="xMidYMax meet"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        {/* Boss Phase 2 Enraged Crimson Aura */}
        {enemyEnraged && !monochrome && (
          <ellipse cx="426" cy="128" rx="72" ry="86" fill="rgba(201,60,60,0.22)" />
        )}

        {/* Ground Contact Shadows */}
        <ellipse cx="144" cy="205" rx="46" ry="8" fill="rgba(0,0,0,0.58)" />
        <ellipse cx="426" cy="205" rx={enemyKind === 'boss' ? 58 : 46} ry="9" fill="rgba(0,0,0,0.62)" />

        {/* Subtle Clash Line on Ground */}
        <line
          x1="190"
          y1="205"
          x2="375"
          y2="205"
          stroke={inParrySweetSpot ? 'rgba(255,230,154,0.45)' : 'rgba(196,104,56,0.22)'}
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />

        {/* Fighter Figures */}
        <PlayerFigure pose={playerPose} />
        <EnemyFigure
          kind={enemyKind}
          pose={enemyPose}
          windupProgress={windupProgress}
          inParrySweetSpot={inParrySweetSpot}
        />

        {/* Contracting Timing Ring at Strike Point during Enemy Windup */}
        {enemyPose === 'windup' && windupProgress > 0 && (
          <g transform="translate(278, 108)">
            {/* Sweet spot golden ring */}
            <circle
              r={targetRadius}
              fill={inParrySweetSpot ? 'rgba(255,230,154,0.18)' : 'none'}
              stroke={inParrySweetSpot ? '#ffe69a' : 'rgba(224,200,154,0.48)'}
              strokeWidth={inParrySweetSpot ? 3.5 : 2}
              strokeDasharray={inParrySweetSpot ? undefined : '5 4'}
            />
            {/* Contracting outer danger ring */}
            <circle
              r={outerRadius}
              fill="none"
              stroke={inParrySweetSpot ? '#ffe69a' : '#ef4444'}
              strokeWidth={inParrySweetSpot ? 4 : 3}
              opacity={0.45 + windupProgress * 0.55}
            />
            {/* Center cue */}
            <text
              y="5"
              textAnchor="middle"
              fill={inParrySweetSpot ? '#fff6cc' : '#fca5a5'}
              fontSize="13"
              fontWeight="900"
              style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
            >
              {inParrySweetSpot ? '彈!' : '!'}
            </text>
          </g>
        )}
      </svg>

      {/* VFX Overlays: Slash Arcs & Golden Parry Sparks */}
      {vfx && vfx.kind !== 'none' && (
        <div
          key={`vfx-${vfx.id}`}
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          {(vfx.kind === 'slash' || vfx.kind === 'heavy' || vfx.kind === 'counter') && (
            <svg
              viewBox="0 0 240 160"
              className="absolute left-[46%] top-[18%] w-40 h-28 animate-slash-sweep"
            >
              <path
                d={
                  vfx.kind === 'heavy'
                    ? 'M20 130 Q120 18 225 46 Q128 58 28 142 Z'
                    : 'M26 122 Q122 44 214 34 Q134 68 38 134 Z'
                }
                fill={vfx.kind === 'heavy' ? '#ffcf87' : '#f3e4cf'}
                opacity="0.92"
              />
            </svg>
          )}
          {vfx.kind === 'parry' && (
            <svg
              viewBox="0 0 180 180"
              className="absolute left-1/2 top-[48%] w-36 h-36 animate-spark-burst"
            >
              <path
                d="M90 10 L100 72 L162 48 L112 90 L166 124 L104 108 L90 170 L76 108 L18 124 L68 90 L22 48 L80 72 Z"
                fill="#ffe69a"
              />
              <circle cx="90" cy="90" r="24" fill="#fffaf0" opacity="0.9" />
            </svg>
          )}
          {vfx.kind === 'hit' && (
            <div className="absolute inset-0 bg-red-600/28 animate-hit-impact" />
          )}
          {vfx.kind === 'dodge' && (
            <div className="absolute left-[22%] bottom-[16%] w-24 h-10 rounded-full bg-sky-300/28 blur-md animate-spark-burst" />
          )}
          {vfx.kind === 'heal' && (
            <div className="absolute left-[14%] top-[24%] w-28 h-28 rounded-full bg-emerald-400/25 blur-lg animate-spark-burst" />
          )}
          {vfx.kind === 'finisher' && (
            <>
              <div className="absolute inset-0 bg-amber-300/25 animate-hit-impact" />
              <svg
                viewBox="0 0 320 200"
                className="absolute left-[38%] top-[10%] w-64 h-44 animate-slash-sweep"
              >
                <path
                  d="M16 172 Q160 12 308 32 Q168 64 26 186 Z"
                  fill="#ffe69a"
                  opacity="0.96"
                />
                <path
                  d="M36 28 Q170 112 296 170 Q158 128 24 44 Z"
                  fill="#ef4444"
                  opacity="0.82"
                />
              </svg>
            </>
          )}
        </div>
      )}

      {/* Floating Callout Banner */}
      {callout && (
        <div
          key={`callout-${callout.id}`}
          className="pointer-events-none absolute left-1/2 top-[22%] z-20 px-3 py-1 rounded bg-black/75 border border-white/15 font-black text-sm sm:text-base tracking-wide whitespace-nowrap shadow-lg animate-float-callout"
          style={{ color: callout.color }}
        >
          {callout.text}
        </div>
      )}

      {/* Optional Center Prompt (QTE preview/key cue/ready banner) */}
      {overlayPrompt}
    </div>
  );
}
