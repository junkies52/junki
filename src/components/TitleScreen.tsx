import { Play, BookOpen } from 'lucide-react';

interface TitleScreenProps {
  hasProgress: boolean;
  unlockedCount: number;
  totalLevels: number;
  onStart: () => void;
  onOpenChapters: () => void;
}

const REFERENCE_ART_URL = '/assets/aistudio/12313123_4c3c1680.png';

export function TitleScreen({
  hasProgress,
  unlockedCount,
  totalLevels,
  onStart,
  onOpenChapters,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-between overflow-hidden bg-[#111c1c]">
      {/* Exact user reference artwork as full-bleed atmospheric backdrop */}
      <img
        src={REFERENCE_ART_URL}
        alt="Hakan'ın kadim şelaleli tapınak sahnesi"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
      />

      {/* Measured atmospheric scrim for high contrast legibility without hiding the artwork */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(16, 26, 26, 0.32) 0%, rgba(12, 20, 20, 0.72) 70%, rgba(8, 14, 14, 0.9) 100%)',
        }}
      />

      {/* Soft drifting golden fireflies */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {[
          { left: '14%', top: '28%', delay: '0s' },
          { left: '26%', top: '62%', delay: '1.2s' },
          { left: '72%', top: '24%', delay: '0.7s' },
          { left: '84%', top: '58%', delay: '2.1s' },
          { left: '46%', top: '20%', delay: '1.7s' },
          { left: '61%', top: '76%', delay: '0.4s' },
        ].map((f, idx) => (
          <span
            key={idx}
            className="absolute w-2 h-2 rounded-full animate-float-slow"
            style={{
              left: f.left,
              top: f.top,
              animationDelay: f.delay,
              background: 'radial-gradient(circle, #fff3ba 0%, #f2b84b 55%, transparent 100%)',
              boxShadow: '0 0 12px rgba(255, 214, 102, 0.85)',
            }}
          />
        ))}
      </div>

      {/* Top quiet subtitle */}
      <div className="relative z-10 pt-8 sm:pt-10 px-6 text-center">
        <p className="font-display text-xs sm:text-sm tracking-[0.22em] text-[#e6d6ae]/90 uppercase drop-shadow">
          Hakan’ın Yolculuğu · Elli Mühür
        </p>
      </div>

      {/* Central Title & Single Focal CTA */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-2xl">
        <h1
          className="font-display text-4xl sm:text-6xl font-bold text-[#f9efcf] tracking-wide leading-[1.12] drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]"
          style={{ textWrap: 'balance' }}
        >
          Elena’ya Mektuplar
        </h1>
        <p className="font-letter italic text-base sm:text-lg text-[#e7dcc0] mt-4 max-w-lg leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          Her kadim mühür açıldığında, şelalelerin ardında bekleyen Elena’dan sana bir mektup ulaşır.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-md font-display font-semibold text-sm sm:text-base tracking-wide text-[#24190c] bg-gradient-to-b from-[#f4d482] via-[#ddb055] to-[#b88635] border border-[#fae5a7] shadow-[0_8px_28px_rgba(0,0,0,0.65),0_0_24px_rgba(242,190,82,0.35)] hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            {hasProgress ? 'Yolculuğa Devam Et' : 'Oyuna Başla'}
          </button>

          <button
            type="button"
            onClick={onOpenChapters}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-md font-medium text-sm text-[#f0e3c0] hud-frame hover:border-[#d9b066] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#d9b066]" />
            Bölümler ({unlockedCount}/{totalLevels})
          </button>
        </div>
      </div>

      {/* Subtle Controls Hint Footer */}
      <div className="relative z-10 pb-6 sm:pb-8 px-6 text-center text-xs sm:text-sm text-[#d6cbb0]/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>WASD / Ok Tuşları · Yürü</span>
        <span aria-hidden="true">·</span>
        <span>E · İt / Çevir</span>
        <span aria-hidden="true">·</span>
        <span>F · Fener</span>
        <span aria-hidden="true">·</span>
        <span>Z · Geri Al</span>
      </div>
    </div>
  );
}
