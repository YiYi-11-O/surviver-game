import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Shield, Zap } from 'lucide-react';
import { soundFX } from '../../game/audio';
import type { DifficultyMode } from '../../game/types';

interface Obstacle {
  lane: number; // 0, 1, 2
  y: number;
  kind: 'crate' | 'wire' | 'water' | 'shield';
  speed: number;
}

interface Act2FloodEscapeGameProps {
  difficulty: DifficultyMode;
  freezeTimers: boolean;
  playerName?: string;
  onComplete: (result: {
    score: number;
    hits: number;
    bonusWater: number;
    failed: boolean;
    failReason?: 'hits' | 'electric' | 'water';
  }) => void;
}

export function Act2FloodEscapeGame({
  difficulty,
  freezeTimers,
  playerName = '林默',
  onComplete,
}: Act2FloodEscapeGameProps) {
  const TARGET_FLOOR = 12;
  const START_FLOOR = 1;
  const MAX_HITS = 5;
  const MAX_WIRE_HITS = 2;
  const MAX_WATER_HITS = 5;
  const SHIELDS_PER_SAVE = 3;
  const DASH_DURATION = 2;
  const DASH_COOLDOWN = 5.5;
  const DURATION = difficulty === 'hardcore' ? 46 : 40;
  const [lane, setLane] = useState(1);
  const [floor, setFloor] = useState(START_FLOOR);
  const [hits, setHits] = useState(0);
  const [wireHits, setWireHits] = useState(0);
  const [waterHits, setWaterHits] = useState(0);
  const [shieldProgress, setShieldProgress] = useState(0);
  const [saveCharges, setSaveCharges] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [dashCd, setDashCd] = useState(0);
  const [dashActive, setDashActive] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'good' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const laneRef = useRef(1);
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const invulnRef = useRef(0);
  const obsRef = useRef<Obstacle[]>([]);
  const spawnRef = useRef(0);
  const hitsRef = useRef(0);
  const wireHitsRef = useRef(0);
  const waterHitsRef = useRef(0);
  const shieldProgressRef = useRef(0);
  const saveChargesRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);
  const waterRef = useRef(0);
  const timeRef = useRef(DURATION);
  const doneRef = useRef(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 2200);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  laneRef.current = lane;

  const moveLane = (dir: -1 | 1) => {
    soundFX.uiClick();
    setLane((prev) => Math.max(0, Math.min(2, prev + dir)));
  };

  const triggerDash = () => {
    if (dashCd > 0) return;
    soundFX.qteSuccess();
    invulnRef.current = Math.max(invulnRef.current, DASH_DURATION);
    setDashActive(DASH_DURATION);
    setDashCd(DASH_COOLDOWN);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        moveLane(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        moveLane(1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerDash();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      if (doneRef.current) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!freezeTimers) {
        timeRef.current = Math.max(0, timeRef.current - dt);
        setTimeLeft(timeRef.current);
        const progress = 1 - timeRef.current / DURATION;
        setFloor(START_FLOOR + progress * (TARGET_FLOOR - START_FLOOR));
      }

      if (invulnRef.current > 0) invulnRef.current -= dt;
      setDashActive((a) => Math.max(0, a - dt));
      setDashCd((c) => Math.max(0, c - dt));

      // Spawn obstacles
      spawnRef.current -= dt;
      if (spawnRef.current <= 0) {
        spawnRef.current = difficulty === 'hardcore' ? 0.56 : 0.72;
        const r = Math.random();
        const kind: Obstacle['kind'] =
          r < 0.35 ? 'crate' : r < 0.60 ? 'wire' : r < 0.84 ? 'water' : 'shield';
        obsRef.current.push({
          lane: Math.floor(Math.random() * 3),
          y: -36,
          kind,
          speed: (difficulty === 'hardcore' ? 280 : 225) + Math.random() * 65,
        });
      }

      const w = canvas.width;
      const h = canvas.height;
      const laneWidth = w / 3;
      const playerY = h - 92;

      // Update & draw background stairwell
      ctx.fillStyle = '#131b1c';
      ctx.fillRect(0, 0, w, h);

      // Moving stair treads
      const offset = ((DURATION - timeRef.current) * 180) % 44;
      ctx.strokeStyle = 'rgba(125,211,252,0.12)';
      ctx.lineWidth = 2;
      for (let y = offset - 44; y < h; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Lane dividers
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(laneWidth, 0);
      ctx.lineTo(laneWidth, h);
      ctx.moveTo(laneWidth * 2, 0);
      ctx.lineTo(laneWidth * 2, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Update obstacles
      const nextObs: Obstacle[] = [];
      for (const o of obsRef.current) {
        o.y += o.speed * dt;
        const cx = o.lane * laneWidth + laneWidth / 2;

        // Draw obstacle
        if (o.kind === 'crate') {
          ctx.fillStyle = '#8a4c26';
          ctx.fillRect(cx - 26, o.y - 20, 52, 40);
          ctx.strokeStyle = '#e8c99f';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx - 26, o.y - 20, 52, 40);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('雜物', cx, o.y + 4);
        } else if (o.kind === 'wire') {
          ctx.fillStyle = '#c93c3c';
          ctx.beginPath();
          ctx.arc(cx, o.y, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e6d7a8';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚡電', cx, o.y + 5);
        } else if (o.kind === 'water') {
          ctx.fillStyle = '#3d697a';
          ctx.beginPath();
          ctx.arc(cx, o.y, 19, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#8cbcc8';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('水', cx, o.y + 4);
        } else {
          ctx.fillStyle = '#5096ad';
          ctx.beginPath();
          ctx.arc(cx, o.y, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#000';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('盾', cx, o.y + 4);
        }

        // Helper: consume a failure-negation shield if available
        const tryConsumeSave = (reason: 'water' | 'electric' | 'hits') => {
          if (saveChargesRef.current <= 0) return false;
          saveChargesRef.current -= 1;
          setSaveCharges(saveChargesRef.current);
          invulnRef.current = 1.2;
          soundFX.systemDing();
          setFlash('good');
          window.setTimeout(() => setFlash(null), 260);
          if (reason === 'water') {
            waterHitsRef.current = 0;
            setWaterHits(0);
            showNotice('護盾抵擋一次失敗！碰水已歸零');
          } else if (reason === 'electric') {
            wireHitsRef.current = 0;
            setWireHits(0);
            if (hitsRef.current >= MAX_HITS) {
              hitsRef.current = 0;
              setHits(0);
            }
            showNotice('護盾抵擋一次失敗！觸電已歸零');
          } else {
            hitsRef.current = 0;
            setHits(0);
            showNotice('護盾抵擋一次失敗！擦撞已歸零');
          }
          return true;
        };

        // Collision
        if (Math.abs(o.y - playerY) < 32 && o.lane === laneRef.current) {
          if (o.kind === 'shield') {
            waterRef.current += 1;
            shieldProgressRef.current += 1;
            if (shieldProgressRef.current >= SHIELDS_PER_SAVE) {
              shieldProgressRef.current = 0;
              saveChargesRef.current += 1;
              setSaveCharges(saveChargesRef.current);
              soundFX.systemDing();
              showNotice('集滿 3 個盾！獲得 1 次失敗抵擋');
            } else {
              soundFX.lootSparkle();
            }
            setShieldProgress(shieldProgressRef.current);
            setFlash('good');
            window.setTimeout(() => setFlash(null), 160);
            continue;
          } else if (invulnRef.current <= 0) {
            soundFX.qteMiss();
            if (o.kind === 'water') {
              waterHitsRef.current += 1;
              setWaterHits(waterHitsRef.current);
              invulnRef.current = 0.7;
              setFlash('hit');
              window.setTimeout(() => setFlash(null), 200);
              if (waterHitsRef.current >= MAX_WATER_HITS) {
                if (!tryConsumeSave('water')) {
                  doneRef.current = true;
                  onComplete({
                    score: Math.max(50, waterRef.current * 80),
                    hits: hitsRef.current,
                    bonusWater: waterRef.current,
                    failed: true,
                    failReason: 'water',
                  });
                  return;
                }
              }
              continue;
            }
            hitsRef.current += 1;
            setHits(hitsRef.current);
            if (o.kind === 'wire') {
              wireHitsRef.current += 1;
              setWireHits(wireHitsRef.current);
            }
            invulnRef.current = 0.7;
            setFlash('hit');
            window.setTimeout(() => setFlash(null), 200);
            if (wireHitsRef.current >= MAX_WIRE_HITS) {
              if (!tryConsumeSave('electric')) {
                doneRef.current = true;
                onComplete({
                  score: Math.max(50, waterRef.current * 80),
                  hits: hitsRef.current,
                  bonusWater: waterRef.current,
                  failed: true,
                  failReason: 'electric',
                });
                return;
              }
              continue;
            }
            if (hitsRef.current >= MAX_HITS) {
              if (!tryConsumeSave('hits')) {
                doneRef.current = true;
                onComplete({
                  score: Math.max(50, waterRef.current * 80),
                  hits: hitsRef.current,
                  bonusWater: waterRef.current,
                  failed: true,
                  failReason: 'hits',
                });
                return;
              }
            }
            continue;
          }
        }

        if (o.y < h + 50) nextObs.push(o);
      }
      obsRef.current = nextObs;

      // Rising flood wave at bottom
      const waveGrad = ctx.createLinearGradient(0, h - 42, 0, h);
      waveGrad.addColorStop(0, 'rgba(14,165,233,0.45)');
      waveGrad.addColorStop(1, 'rgba(3,105,161,0.95)');
      ctx.fillStyle = waveGrad;
      ctx.fillRect(0, h - 42, w, 42);

      // Player character (Lin Mo with backpack)
      const px = laneRef.current * laneWidth + laneWidth / 2;
      ctx.fillStyle = invulnRef.current > 0 ? '#6c9eb0' : '#c46838';
      ctx.beginPath();
      ctx.arc(px, playerY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = saveChargesRef.current > 0 ? '#6ca6b5' : '#ffffff';
      ctx.lineWidth = saveChargesRef.current > 0 ? 4 : 3;
      ctx.stroke();
      const displayName = (playerNameRef.current.trim() || '林默');
      const shortName = displayName.length > 3 ? displayName.slice(0, 3) : displayName;
      ctx.fillStyle = '#0e1110';
      ctx.font = shortName.length >= 3 ? 'bold 10px sans-serif' : 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shortName, px, playerY + 4);

      if (timeRef.current <= 0) {
        doneRef.current = true;
        soundFX.systemDing();
        const score = Math.max(
          200,
          1000 + waterRef.current * 150 - hitsRef.current * 180 - waterHitsRef.current * 100,
        );
        onComplete({
          score,
          hits: hitsRef.current,
          bonusWater: waterRef.current,
          failed: false,
        });
        return;
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [difficulty, freezeTimers, onComplete]);

  return (
    <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto overscroll-y-contain p-4 pt-24 pb-4 bg-black/55">
      <div
        className={`my-auto w-full max-w-[540px] bg-[#101616]/96 border rounded-md p-4 transition-colors ${
          flash === 'hit'
            ? 'border-red-500'
            : flash === 'good'
              ? 'border-cyan-400'
              : 'border-sky-500/35'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-xs text-sky-400 font-semibold">
              小遊戲 · 洪水攀登躲避戰
            </div>
            <div className="text-base font-bold text-white">
              樓梯衝刺：{Math.min(TARGET_FLOOR, Math.floor(floor))}F → {TARGET_FLOOR}F 天台
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 font-mono-num text-xs">
            <span className="flex items-center gap-1 text-cyan-300" title="每集滿 3 個盾可抵擋 1 次失敗">
              <Shield className="w-3.5 h-3.5" />盾 {shieldProgress}/{SHIELDS_PER_SAVE}
              {saveCharges > 0 && (
                <span className="text-emerald-300 font-bold ml-1">抵擋×{saveCharges}</span>
              )}
            </span>
            <span className={waterHits >= MAX_WATER_HITS - 1 ? 'text-sky-300 font-bold' : 'text-sky-300'}>
              碰水 {waterHits}/{MAX_WATER_HITS}
            </span>
            <span className={wireHits >= MAX_WIRE_HITS - 1 ? 'text-yellow-300 font-bold' : 'text-yellow-300'}>
              觸電 {wireHits}/{MAX_WIRE_HITS}
            </span>
            <span className={hits >= MAX_HITS - 1 ? 'text-red-400 font-bold' : 'text-red-400'}>
              擦撞 {hits}/{MAX_HITS}
            </span>
            <span className="text-amber-400 text-base font-bold">{timeLeft.toFixed(1)}s</span>
          </div>
        </div>

        <div className="relative">
          <canvas
            ref={canvasRef}
            width={480}
            height={420}
            className="w-full h-[360px] sm:h-[400px] rounded-xl border border-[rgba(148,140,122,0.34)]"
          />
          {notice && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-[#142327]/95 border border-cyan-400/70 text-cyan-100 text-xs font-bold whitespace-nowrap shadow-lg">
              {notice}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 mt-3">
          <button
            onClick={() => moveLane(-1)}
            className="flex items-center justify-center gap-1.5 py-3 rounded-lg bg-white/10 hover:bg-sky-500/25 border border-[rgba(148,140,122,0.34)] text-sm font-bold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            左閃 (A/←)
          </button>
          <button
            onClick={triggerDash}
            disabled={dashCd > 0}
            className="flex items-center justify-center gap-1.5 py-3 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 disabled:opacity-60 border border-amber-400/50 text-xs font-bold text-amber-200 cursor-pointer font-mono-num"
          >
            <Zap className="w-4 h-4 shrink-0" />
            {dashActive > 0
              ? `無敵中 ${dashActive.toFixed(1)}s`
              : dashCd > 0
                ? `冷卻 ${dashCd.toFixed(1)}s`
                : '無敵衝刺 (Space)'}
          </button>
          <button
            onClick={() => moveLane(1)}
            className="flex items-center justify-center gap-1.5 py-3 rounded-lg bg-white/10 hover:bg-sky-500/25 border border-[rgba(148,140,122,0.34)] text-sm font-bold text-white cursor-pointer"
          >
            右閃 (D/→)
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
