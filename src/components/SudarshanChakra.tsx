import React, { useId } from 'react';
import { cn } from '@/lib/utils';

interface SudarshanChakraProps {
  size?: number;
  className?: string;
  animated?: boolean;
  title?: string;
}

/**
 * Sudarshan — the chakra of Lord Jagannath.
 * Twenty-four spokes, a lotus nave, and a gold-leaf gradient. Purely decorative.
 */
const SudarshanChakra: React.FC<SudarshanChakraProps> = ({
  size = 40,
  className,
  animated = true,
  title,
}) => {
  const uid = useId().replace(/[:]/g, '');
  const spokeAngles = Array.from({ length: 24 }, (_, i) => i * 15);
  const petalAngles = Array.from({ length: 8 }, (_, i) => i * 45);

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
      role={title ? 'img' : 'presentation'}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="hsl(46 88% 74%)" />
          <stop offset="42%" stopColor="hsl(41 78% 56%)" />
          <stop offset="100%" stopColor="hsl(31 68% 36%)" />
        </linearGradient>
        <radialGradient id={`nave-${uid}`} cx="42%" cy="38%" r="65%">
          <stop offset="0%" stopColor="hsl(45 92% 80%)" />
          <stop offset="65%" stopColor="hsl(39 76% 52%)" />
          <stop offset="100%" stopColor="hsl(32 66% 36%)" />
        </radialGradient>
      </defs>

      <g className={animated ? 'chakra-spin' : undefined}>
        {/* Outer rim and inner rim */}
        <circle cx="50" cy="50" r="47" fill="none" stroke={`url(#gold-${uid})`} strokeWidth="1.1" />
        <circle cx="50" cy="50" r="42.5" fill="none" stroke={`url(#gold-${uid})`} strokeWidth="0.45" strokeDasharray="1.4 2.4" opacity="0.85" />

        {/* Twenty-four spokes */}
        {spokeAngles.map((angle) => (
          <g key={angle} transform={`rotate(${angle} 50 50)`}>
            <line x1="50" y1="7.5" x2="50" y2="21.5" stroke={`url(#gold-${uid})`} strokeWidth="1.15" strokeLinecap="round" />
            <circle cx="50" cy="7.5" r="1.15" fill={`url(#gold-${uid})`} />
          </g>
        ))}

        {/* Inner chakra ring */}
        <circle cx="50" cy="50" r="21" fill="none" stroke={`url(#gold-${uid})`} strokeWidth="1.3" />
        <circle cx="50" cy="50" r="17.5" fill="none" stroke={`url(#gold-${uid})`} strokeWidth="0.4" opacity="0.7" />

        {/* Lotus nave — eight petals */}
        {petalAngles.map((angle) => (
          <ellipse
            key={angle}
            cx="50"
            cy="38"
            rx="3.2"
            ry="7.2"
            fill={`url(#gold-${uid})`}
            fillOpacity="0.34"
            stroke={`url(#gold-${uid})`}
            strokeWidth="0.5"
            transform={`rotate(${angle} 50 50)`}
          />
        ))}

        {/* Central nave */}
        <circle cx="50" cy="50" r="8.2" fill={`url(#nave-${uid})`} stroke={`url(#gold-${uid})`} strokeWidth="0.8" />
        <circle cx="50" cy="50" r="3" fill="hsl(42 55% 96%)" fillOpacity="0.92" />
        <circle cx="48.7" cy="48.7" r="1.1" fill="hsl(0 0% 100%)" fillOpacity="0.85" />
      </g>

      {/* Fixed halo ring */}
      <circle cx="50" cy="50" r="48.6" fill="none" stroke={`url(#gold-${uid})`} strokeWidth="0.4" opacity="0.45" />
    </svg>
  );
};

export default SudarshanChakra;
