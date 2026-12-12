import React from 'react';
import SudarshanChakra from '@/components/SudarshanChakra';

const AnimatedBackground: React.FC = () => {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
      {/* Base wash */}
      <div className="absolute inset-0 bg-background" />

      {/* Gold dawn and indigo dusk */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 12% -5%, hsl(var(--gold) / 0.12), transparent 54%), radial-gradient(ellipse at 92% 105%, hsl(var(--primary) / 0.10), transparent 58%)',
        }}
      />

      {/* Two turns of the chakra, far behind the work */}
      <div className="absolute -top-40 -right-40 opacity-[0.05] dark:opacity-[0.07]">
        <SudarshanChakra size={720} />
      </div>
      <div className="absolute -bottom-52 -left-52 opacity-[0.04] dark:opacity-[0.06]">
        <SudarshanChakra size={780} animated={false} />
      </div>

      {/* Breathing temple lamps */}
      <div className="absolute top-[-20%] left-[-10%] w-[80%] h-[80%] bg-gold/5 rounded-full blur-[150px] animate-breathe" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] bg-primary/5 rounded-full blur-[130px]" />

      {/* Paper grain */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.05]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        }}
      />
    </div>
  );
};

export default AnimatedBackground;
