import React, { useEffect, useRef, useState } from 'react';

interface SudershanIntroProps {
  onComplete?: () => void;
  duration?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  hue: number;
}

export const SudershanIntro: React.FC<SudershanIntroProps> = ({
  onComplete,
  duration = 4600,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chakraRef = useRef<HTMLDivElement | null>(null);
  const wordmarkRef = useRef<HTMLDivElement | null>(null);
  const [isDone, setIsDone] = useState(false);
  const [isFading, setIsFading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const chakraEl = chakraRef.current;
    const wordmarkEl = wordmarkRef.current;
    if (!canvas || !chakraEl || !wordmarkEl) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId = 0;
    const particles: Particle[] = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const spawnParticles = (x: number, y: number, count: number, burst = false) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = burst ? Math.random() * 4.5 + 1.5 : Math.random() * 1.8 + 0.3;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed - (burst ? 0 : 0.8),
          vy: Math.sin(angle) * speed,
          size: Math.random() * 2.6 + 0.8,
          alpha: 1,
          decay: Math.random() * 0.022 + 0.012,
          hue: 38 + Math.random() * 14,
        });
      }
    };

    const easeOutCubic = (progress: number) => 1 - Math.pow(1 - progress, 3);
    const startTime = performance.now();
    const sweepDuration = duration * 0.52;
    const holdDuration = duration * 0.28;
    const fadeDuration = duration * 0.2;
    let rotationAngle = 0;
    let fadeTriggered = false;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const w = canvas.width;
      const h = canvas.height;
      const centerY = h / 2;

      ctx.clearRect(0, 0, w, h);

      const wordRect = wordmarkEl.getBoundingClientRect();
      const chakraSize = chakraEl.offsetWidth || 120;
      const gap = Math.min(28, w * 0.03);
      const startX = -chakraSize;
      const targetX = wordRect.right + gap + chakraSize / 2;

      let currentX = targetX;
      let spinSpeed = 7.5;

      if (elapsed < sweepDuration) {
        const progress = easeOutCubic(elapsed / sweepDuration);
        currentX = startX + (targetX - startX) * progress;
        spinSpeed = 14 - progress * 6.5;

        if (Math.random() < 0.85) {
          spawnParticles(currentX, centerY + (Math.random() - 0.5) * 50, 3);
        }

        const revealRightPx = Math.max(0, currentX - wordRect.left);
        const clipPercent = Math.min(100, Math.max(0, (revealRightPx / wordRect.width) * 100));
        wordmarkEl.style.clipPath = `inset(0 ${100 - clipPercent}% 0 0)`;
      } else {
        wordmarkEl.style.clipPath = 'inset(0 0% 0 0)';
        if (Math.random() < 0.35) {
          spawnParticles(targetX, centerY, 1, true);
        }
      }

      rotationAngle = (rotationAngle + spinSpeed) % 360;
      chakraEl.style.transform =
        `translate3d(${currentX - chakraSize / 2}px, ${centerY - chakraSize / 2}px, 0) rotate(${rotationAngle}deg)`;

      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.alpha -= particle.decay;

        if (particle.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = particle.alpha;
        ctx.fillStyle = `hsl(${particle.hue}, 95%, 65%)`;
        ctx.shadowBlur = 10;
        ctx.shadowColor = `hsl(${particle.hue}, 100%, 55%)`;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (elapsed >= sweepDuration + holdDuration && !fadeTriggered) {
        fadeTriggered = true;
        setIsFading(true);
      }

      if (elapsed < sweepDuration + holdDuration + fadeDuration) {
        animationFrameId = requestAnimationFrame(animate);
      } else {
        setIsDone(true);
        onComplete?.();
      }
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
    };
  }, [duration, onComplete]);

  if (isDone) return null;

  const blades = Array.from({ length: 24 }, (_, i) => i * 15);
  const petals = Array.from({ length: 12 }, (_, i) => i * 30);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: '#060508',
        backgroundImage:
          'radial-gradient(circle at 50% 50%, rgba(255, 184, 48, 0.12) 0%, rgba(6, 5, 8, 1) 65%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        opacity: isFading ? 0 : 1,
        transition: `opacity ${Math.round(duration * 0.2)}ms cubic-bezier(0.4, 0, 0.2, 1)`,
        pointerEvents: isFading ? 'none' : 'auto',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      />

      <div
        ref={wordmarkRef}
        style={{
          position: 'relative',
          transform: 'translateX(-58px)',
          fontFamily: "'Cinzel', 'Trajan Pro', Georgia, serif",
          fontSize: 'clamp(2.2rem, 6vw, 4.75rem)',
          fontWeight: 800,
          letterSpacing: '0.24em',
          textTransform: 'uppercase',
          background:
            'linear-gradient(180deg, #fff6d6 0%, #f5c351 45%, #c78214 85%, #ffdf8e 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 0 22px rgba(245, 195, 81, 0.45))',
          clipPath: 'inset(0 100% 0 0)',
          userSelect: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        SUDARSHAN
      </div>

      <div
        ref={chakraRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 'clamp(92px, 11vw, 134px)',
          height: 'clamp(92px, 11vw, 134px)',
          willChange: 'transform',
          filter: 'drop-shadow(0 0 24px rgba(255, 196, 54, 0.85))',
          pointerEvents: 'none',
        }}
      >
        <svg viewBox="0 0 200 200" width="100%" height="100%">
          <defs>
            <radialGradient id="chakraCoreGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#ffe27a" />
              <stop offset="75%" stopColor="#e89412" />
              <stop offset="100%" stopColor="#8c4800" />
            </radialGradient>
            <linearGradient id="bladeGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff3b8" />
              <stop offset="50%" stopColor="#f2b233" />
              <stop offset="100%" stopColor="#9e5806" />
            </linearGradient>
          </defs>

          {blades.map((angle) => (
            <path
              key={angle}
              d="M100 6 C108 14, 113 24, 107 32 L95 30 C98 20, 96 13, 100 6 Z"
              fill="url(#bladeGold)"
              transform={`rotate(${angle} 100 100)`}
            />
          ))}

          <circle cx="100" cy="100" r="72" fill="none" stroke="url(#bladeGold)" strokeWidth="7" />
          <circle cx="100" cy="100" r="63" fill="none" stroke="#fff0b3" strokeWidth="1.5" strokeDasharray="4 4" />

          {petals.map((angle) => (
            <path
              key={angle}
              d="M100 38 C108 54, 108 68, 100 82 C92 68, 92 54, 100 38 Z"
              fill="url(#bladeGold)"
              opacity="0.9"
              transform={`rotate(${angle} 100 100)`}
            />
          ))}

          <polygon points="100,48 145,126 55,126" fill="none" stroke="#ffe58f" strokeWidth="2.5" />
          <polygon points="100,152 145,74 55,74" fill="none" stroke="#ffe58f" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="22" fill="url(#chakraCoreGlow)" />
          <circle cx="100" cy="100" r="9" fill="#ffffff" />
        </svg>
      </div>
    </div>
  );
};

export default SudershanIntro;
