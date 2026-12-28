import { useEffect, useRef } from 'react';
import coverArt from '../assets/images/cover_wasteland_keyart_1798460229760.jpg';
import storyModeCoverArt from '../assets/images/story_mode_cover_1798461130516.jpg';
import act1Art from '../assets/images/story_act1_apartment_1798460231542.jpg';
import act2Art from '../assets/images/story_act2_flood_1798460230785.jpg';
import act5Art from '../assets/images/story_act5_bunker_1798460233323.jpg';
import type { ActId, GamePhase, WeatherType } from '../game/types';

export interface Scene3DProps {
  act: ActId;
  phase: GamePhase;
  weather: WeatherType;
  foresightRed: boolean;
  quakeIntensity: number; // 0..1
  monochrome: boolean;
  waterLevelRatio: number; // 0..1 for Act 2 flood rise
  valveProgress: number; // 0..100 for Act 5 spinning valve
  valveJammed: boolean;
  walkStep: number; // 0..4 for Act 6 walk & slip
  hasStone: boolean;
  thirdPerson: boolean;
  suppliesDelivered: boolean;
  timeOfDayOverride: number | null;
}

interface Particle {
  x: number;
  y: number;
  len: number;
  speed: number;
  drift: number;
  alpha: number;
  size: number;
}

export function Scene3D(props: Scene3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef<Scene3DProps>(props);
  propsRef.current = props;

  const isTitle = props.phase === 'title';

  // Choose matching oil-painted backdrop for each act & weather beat
  const backdropSrc = isTitle
    ? storyModeCoverArt
    : props.act === 1
      ? act1Art
      : props.act === 2
        ? props.weather === 'clear'
          ? act1Art
          : act2Art
        : props.act === 3
          ? storyModeCoverArt
          : props.act === 4
            ? coverArt
            : props.act === 5 || props.act === 6
              ? act5Art
              : storyModeCoverArt;

  // Mood tint & grading matching Survival Edition (廢土孤境) desaturated oil-painting aesthetic
  let tintOverlay = 'rgba(14, 17, 16, 0.14)';
  let imgFilter = 'contrast(1.07) saturate(0.78) brightness(0.92)';
  let extraScale = 1.03;
  let extraTranslateY = 0;
  let extraRotate = 0;

  if (isTitle) {
    tintOverlay = 'rgba(14, 17, 16, 0.08)';
    imgFilter = 'contrast(1.06) saturate(0.90) brightness(0.98)';
  } else if (props.act === 1) {
    tintOverlay = props.foresightRed ? 'rgba(92, 18, 16, 0.44)' : 'rgba(54, 38, 22, 0.18)';
    imgFilter = 'contrast(1.08) saturate(0.78) brightness(0.86)';
  } else if (props.act === 2) {
    if (props.weather === 'clear') {
      tintOverlay = 'rgba(52, 36, 22, 0.22)';
      imgFilter = 'contrast(1.08) saturate(0.76) brightness(0.86)';
    } else {
      tintOverlay = 'rgba(14, 24, 28, 0.28)';
      imgFilter = 'contrast(1.09) saturate(0.72) brightness(0.84)';
    }
  } else if (props.act === 3) {
    tintOverlay = 'rgba(66, 46, 26, 0.34)';
    imgFilter = 'contrast(1.08) saturate(0.62) sepia(0.24) brightness(0.80)';
  } else if (props.act === 4) {
    tintOverlay = 'rgba(42, 32, 22, 0.24)';
    imgFilter = 'contrast(1.09) saturate(0.74) brightness(0.84)';
  } else if (props.act === 5) {
    tintOverlay = props.valveJammed ? 'rgba(84, 22, 18, 0.36)' : 'rgba(22, 34, 22, 0.28)';
    imgFilter = 'contrast(1.1) saturate(0.74) brightness(0.80)';
  } else if (props.act === 6) {
    // Deep shadowed bunker zoom progression as protagonist walks forward and slips
    tintOverlay = props.walkStep >= 4 ? 'rgba(64, 10, 10, 0.56)' : 'rgba(8, 14, 11, 0.52)';
    imgFilter = 'contrast(1.14) saturate(0.55) brightness(0.60)';
    extraScale = 1.05 + props.walkStep * 0.085;
    extraTranslateY = props.walkStep >= 4 ? 18 : -props.walkStep * 4;
    extraRotate = props.walkStep >= 4 ? -9 : 0;
  }

  // Forced weather tint override
  if (!isTitle && props.act !== 6) {
    if (props.weather === 'acid_rain') {
      tintOverlay = 'rgba(28, 42, 18, 0.36)';
    } else if (props.weather === 'sandstorm') {
      tintOverlay = 'rgba(68, 48, 28, 0.38)';
    } else if (props.weather === 'blizzard') {
      tintOverlay = 'rgba(30, 44, 54, 0.34)';
    }
  }

  if (props.timeOfDayOverride !== null && !isTitle && props.act !== 6) {
    const daylight = Math.sin(((props.timeOfDayOverride - 6) / 12) * Math.PI);
    const bright = Math.max(0.45, Math.min(1.06, 0.65 + daylight * 0.35));
    imgFilter = `contrast(1.08) saturate(0.76) brightness(${bright.toFixed(2)})`;
  }

  if (props.monochrome) {
    imgFilter = 'grayscale(1) contrast(1.42) brightness(0.92)';
  }

  // Event-driven pointer parallax on the painted backdrop (avoids idle compositor repaints)
  useEffect(() => {
    const el = bgRef.current;
    if (!el) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const onMove = (e: PointerEvent) => {
      const px = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * -18;
      const py = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * -10;
      el.style.setProperty('--parallax-x', `${px.toFixed(1)}px`);
      el.style.setProperty('--parallax-y', `${py.toFixed(1)}px`);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  // Lightweight 2D Canvas atmospheric overlay (rain, acid rain, sandstorm dust, embers, snow)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let w = window.innerWidth;
    let h = window.innerHeight;
    const resize = () => {
      w = Math.max(1, window.innerWidth);
      h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = 96;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      len: 12 + Math.random() * 18,
      speed: 240 + Math.random() * 260,
      drift: -30 + Math.random() * 60,
      alpha: 0.16 + Math.random() * 0.34,
      size: 1.4 + Math.random() * 2.2,
    }));

    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      const titleMode = p.phase === 'title';

      ctx.clearRect(0, 0, w, h);

      const isAcid = p.weather === 'acid_rain' || (!titleMode && p.act === 5);
      const isRain =
        !titleMode && (p.weather === 'cold_rain' || (p.act === 2 && p.weather !== 'clear') || isAcid);
      const isSnow = !titleMode && p.weather === 'blizzard';
      const isSand = !titleMode && (p.weather === 'sandstorm' || p.act === 3);

      // Storm lightning flash on Act 2 once storm hits
      if (!titleMode && p.act === 2 && p.weather !== 'clear' && Math.sin(now * 0.0023) > 0.992) {
        ctx.fillStyle = 'rgba(182, 206, 214, 0.18)';
        ctx.fillRect(0, 0, w, h);
      }

      for (let i = 0; i < count; i++) {
        const pt = particles[i];
        if (isRain) {
          pt.y += pt.speed * dt * 1.45;
          pt.x -= 48 * dt;
          if (pt.y > h + 24) {
            pt.y = -24;
            pt.x = Math.random() * (w + 120);
          }
          ctx.strokeStyle = isAcid
            ? `rgba(152, 184, 60, ${(pt.alpha * 0.65).toFixed(2)})`
            : `rgba(140, 188, 200, ${(pt.alpha * 0.68).toFixed(2)})`;
          ctx.lineWidth = isAcid ? 1.3 : 1.1;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - 4, pt.y + pt.len);
          ctx.stroke();
        } else if (isSnow) {
          pt.y += pt.speed * dt * 0.22;
          pt.x += (pt.drift * 0.6 + Math.sin(now * 0.001 + i) * 14) * dt;
          if (pt.y > h + 10) {
            pt.y = -10;
            pt.x = Math.random() * w;
          }
          ctx.fillStyle = `rgba(229, 224, 213, ${(pt.alpha * 0.85).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (isSand) {
          pt.x += (pt.speed * 0.34 + 60) * dt;
          pt.y += pt.drift * 0.28 * dt;
          if (pt.x > w + 10) {
            pt.x = -10;
            pt.y = Math.random() * h;
          }
          if (pt.y > h) pt.y = 0;
          if (pt.y < 0) pt.y = h;
          ctx.fillStyle = `rgba(198, 152, 98, ${(pt.alpha * 0.55).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * 0.9, 0, Math.PI * 2);
          ctx.fill();
        } else if (titleMode || p.act === 1 || (p.act === 2 && p.weather === 'clear') || p.act === 4) {
          // Slow drifting warm ash / dust embers matching campfire mood
          pt.y -= pt.speed * dt * 0.075;
          pt.x += (Math.sin(now * 0.0007 + i) * 16 + 8) * dt;
          if (pt.y < -12) {
            pt.y = h + 12;
            pt.x = Math.random() * w;
          }
          if (pt.x > w + 12) pt.x = -12;
          ctx.fillStyle =
            p.act === 1
              ? `rgba(223, 176, 116, ${(pt.alpha * 0.42).toFixed(2)})`
              : `rgba(217, 137, 82, ${(pt.alpha * 0.52).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Act 2 flood rising overlay height
  const floodOpacity = !isTitle && props.act === 2 ? Math.min(0.62, props.waterLevelRatio * 0.65) : 0;

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#0e1110]">
      {/* Oil-Painted Backdrop Layer with smooth crossfade & parallax */}
      <div
        ref={bgRef}
        className="w-full h-full transition-transform duration-700 ease-out will-change-transform"
        style={{
          transform: `translate3d(var(--parallax-x, 0px), calc(var(--parallax-y, 0px) + ${extraTranslateY}px), 0) scale(${extraScale}) rotate(${extraRotate}deg)`,
        }}
      >
        <img
          key={backdropSrc}
          src={backdropSrc}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center transition-all duration-700 select-none pointer-events-none"
          style={{ filter: imgFilter }}
        />
      </div>

      {/* Mood Color Grade Tint */}
      <div
        className="pointer-events-none fixed inset-0 transition-colors duration-700"
        style={{ backgroundColor: tintOverlay }}
      />

      {/* Act 2 Rising Flood Water Atmospheric Veil */}
      {floodOpacity > 0 && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-0 transition-all duration-500"
          style={{
            height: `${Math.min(72, props.waterLevelRatio * 72)}%`,
            background:
              'linear-gradient(180deg, rgba(80, 125, 142, 0.25) 0%, rgba(16, 30, 36, 0.85) 100%)',
            opacity: floodOpacity,
          }}
        />
      )}

      {/* Live Atmospheric Particle Canvas (rain / acid rain / dust / embers / snow) */}
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 w-full h-full" />

      {/* Measured Scrim matching unified #mode-cover vignette */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background: isTitle
            ? 'radial-gradient(ellipse 84% 76% at 72% 48%, rgba(14,17,16,0.03) 0%, rgba(14,17,16,0.34) 70%, rgba(10,12,11,0.82) 100%), linear-gradient(96deg, rgba(11,14,13,0.86) 0%, rgba(11,14,13,0.58) 38%, rgba(11,14,13,0.08) 68%, rgba(11,14,13,0.18) 100%), linear-gradient(180deg, rgba(10,12,11,0.44) 0%, rgba(10,12,11,0) 24%, rgba(10,12,11,0) 70%, rgba(10,12,11,0.84) 100%)'
            : 'radial-gradient(ellipse 85% 78% at 50% 45%, rgba(14,17,16,0.04) 0%, rgba(14,17,16,0.45) 75%, rgba(10,12,11,0.82) 100%), linear-gradient(180deg, rgba(10,12,11,0.52) 0%, rgba(10,12,11,0) 28%, rgba(10,12,11,0) 64%, rgba(10,12,11,0.86) 100%)',
        }}
      />

      {/* Unified Oil-Painting Film Grain Overlay */}
      <div className="pointer-events-none fixed inset-0 wasteland-grain" />

      {/* Foresight Crimson Flash & QTE Scanlines */}
      {props.foresightRed && (
        <div className="pointer-events-none fixed inset-0 bg-red-600/35 mix-blend-screen animate-foresight-flash scanlines" />
      )}
      {props.monochrome && (
        <div className="pointer-events-none fixed inset-0 scanlines bg-black/20" />
      )}
    </div>
  );
}
