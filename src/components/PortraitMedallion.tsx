import { useEffect, useRef } from 'react';

interface PortraitMedallionProps {
  /** Ratio 0..1 of lantern/progress energy */
  progressRatio: number;
  /** Ratio 0..1 of powered rune plates */
  runeRatio: number;
  hasKey: boolean;
  levelHasKey: boolean;
  letterCount: number;
  totalLetters: number;
  lanternActive: boolean;
  onLanternClick: () => void;
  onJournalClick: () => void;
}

const REFERENCE_ART_URL = '/assets/aistudio/12313123_4c3c1680.png';

/**
 * Renders Hakan's authentic bottom-left RPG portrait medallion cropped directly from the user's
 * reference artwork, paired with antique vitality/rune bars and the three carved inventory slots:
 * Fener (Lantern pulse), Anahtar (Key), and Mektuplar (Elena's letters journal).
 */
export function PortraitMedallion({
  progressRatio,
  runeRatio,
  hasKey,
  levelHasKey,
  letterCount,
  totalLetters,
  lanternActive,
  onLanternClick,
  onJournalClick,
}: PortraitMedallionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = REFERENCE_ART_URL;
    img.onload = () => {
      const cvs = canvasRef.current;
      if (!cvs) return;
      const ctx = cvs.getContext('2d');
      if (!ctx) return;
      const size = cvs.width;
      ctx.clearRect(0, 0, size, size);

      // Exact verified pixel region of Hakan's face inside 1281x614 artwork:
      // center ≈ (68, 545), inner circle diameter ≈ 76px
      const sx = 30;
      const sy = 507;
      const sw = 76;
      const sh = 76;

      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
      // Warm gentle rim shading inside medallion bezel
      const vignette = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.34,
        size / 2,
        size / 2,
        size * 0.52
      );
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(18,14,10,0.52)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
    };
  }, []);

  return (
    <div className="flex items-end gap-2.5 select-none pointer-events-auto">
      {/* Ornate Circular Portrait Frame with Cyan Corner Gems */}
      <div className="relative flex-shrink-0 w-[84px] h-[84px] sm:w-[94px] sm:h-[94px]">
        {/* Outer stone & brass ring */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              'conic-gradient(from 180deg, #9d8b69, #5c4f38, #c4ad7e, #4a3f2d, #9d8b69)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.72), inset 0 1px 2px rgba(255,240,196,0.4)',
            padding: '5px',
          }}
        >
          <div className="w-full h-full rounded-full overflow-hidden border-2 border-[#2a2319] bg-[#2a221a]">
            <canvas ref={canvasRef} width={160} height={160} className="w-full h-full object-cover" />
          </div>
        </div>

        {/* Iconic Cyan Diamond Gems at cardinal edges */}
        <span
          aria-hidden="true"
          className="absolute -top-1 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-gradient-to-br from-[#d9ffff] via-[#5be2ff] to-[#1e7898] border border-[#2c2519] shadow-[0_0_8px_rgba(94,232,255,0.65)]"
        />
        <span
          aria-hidden="true"
          className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-gradient-to-br from-[#d9ffff] via-[#5be2ff] to-[#1e7898] border border-[#2c2519] shadow-[0_0_8px_rgba(94,232,255,0.55)]"
        />
        <span
          aria-hidden="true"
          className="absolute top-1/2 -left-1 -translate-y-1/2 w-3 h-3 rotate-45 bg-gradient-to-br from-[#d9ffff] via-[#5be2ff] to-[#1e7898] border border-[#2c2519] shadow-[0_0_8px_rgba(94,232,255,0.55)]"
        />
        <span
          aria-hidden="true"
          className="absolute top-1/2 -right-1 -translate-y-1/2 w-3 h-3 rotate-45 bg-gradient-to-br from-[#d9ffff] via-[#5be2ff] to-[#1e7898] border border-[#2c2519] shadow-[0_0_8px_rgba(94,232,255,0.65)]"
        />
      </div>

      {/* Right Column: Nameplate Bars + 3 Carved Inventory Slots */}
      <div className="flex flex-col gap-2 pb-1">
        {/* Progress / Rune Energy Bars matching the artwork */}
        <div className="hud-frame rounded-md px-2.5 py-2 flex flex-col gap-1.5 min-w-[164px] sm:min-w-[196px]">
          <div className="flex items-center justify-between text-[11px] leading-none">
            <span className="font-display font-semibold tracking-wide text-[#f4e6c1]">Hakan</span>
            <span className="text-[#b8aa8b] tabular-nums">{letterCount}/{totalLetters} Mektup</span>
          </div>
          {/* Warm Amber Journey Bar */}
          <div className="h-2.5 rounded-sm bg-[#161310] border border-[#4e4332] overflow-hidden">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${Math.max(8, Math.round(progressRatio * 100))}%`,
                background: 'linear-gradient(90deg, #a64a28 0%, #d97a41 60%, #f2b463 100%)',
              }}
            />
          </div>
          {/* Glowing Cyan Rune Resonance Bar */}
          <div className="h-2 rounded-sm bg-[#10181b] border border-[#3a4a4e] overflow-hidden">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${Math.max(0, Math.round(runeRatio * 100))}%`,
                background: 'linear-gradient(90deg, #217b96 0%, #4bd4f0 65%, #c4ffff 100%)',
                boxShadow: runeRatio > 0 ? '0 0 10px rgba(90, 232, 255, 0.55)' : 'none',
              }}
            />
          </div>
        </div>

        {/* Three Antique Inventory Slots: Fener | Anahtar | Mektuplar */}
        <div className="flex items-center gap-2">
          {/* Lantern Slot (Active Pulse Hint) */}
          <button
            type="button"
            onClick={onLanternClick}
            title="Feneri Parlat (F) — Bağlantıları gösterir"
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-md flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer ${
              lanternActive ? 'hud-slot hud-slot-active' : 'hud-slot hover:border-[#c9a967]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 sm:w-6 sm:h-6" fill="none">
              <path
                d="M9 5h6M10 3h4v2h-4V3zM8 9h8l-1 9H9L8 9zM7 18h10v2H7v-2z"
                stroke="#f5ca6d"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <rect x="9.5" y="10" width="5" height="6.5" rx="1" fill="#ffd978" opacity="0.82" />
            </svg>
            <span className="text-[9px] text-[#d6c294] leading-none mt-0.5 font-medium">F</span>
          </button>

          {/* Golden Key Slot */}
          <div
            title={
              !levelHasKey
                ? 'Bu odada kilit yok'
                : hasKey
                ? 'Kadim Anahtar alındı'
                : 'Kapıyı açmak için Altın Anahtarı bul'
            }
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-md flex flex-col items-center justify-center ${
              hasKey ? 'hud-slot hud-slot-active' : 'hud-slot opacity-75'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 sm:w-6 sm:h-6" fill="none">
              <circle
                cx="8"
                cy="12"
                r="3.5"
                stroke={hasKey ? '#ffd973' : levelHasKey ? '#a88f59' : '#585143'}
                strokeWidth="1.8"
              />
              <path
                d="M11.5 12H20M17 12v3M20 12v2.5"
                stroke={hasKey ? '#ffd973' : levelHasKey ? '#a88f59' : '#585143'}
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-[9px] leading-none mt-0.5 font-medium text-[#b5a47d]">
              {!levelHasKey ? '—' : hasKey ? 'Var' : 'Kilit'}
            </span>
          </div>

          {/* Elena's Letters Journal Slot */}
          <button
            type="button"
            onClick={onJournalClick}
            title="Elena'nın Mektupları ve Bölümler (M)"
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-md hud-slot hover:border-[#d9b066] flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer relative"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 sm:w-6 sm:h-6" fill="none">
              <path
                d="M5 5.5A1.5 1.5 0 016.5 4H18v15H6.5A1.5 1.5 0 005 20.5v-15z"
                fill="#7a4c32"
                stroke="#d6b47a"
                strokeWidth="1.5"
              />
              <path d="M9 8h6M9 11.5h5M9 15h4" stroke="#f0d9ab" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
            <span className="text-[9px] text-[#e6cf9f] leading-none mt-0.5 font-medium tabular-nums">
              {letterCount}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
