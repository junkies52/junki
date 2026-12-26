import { X, ArrowRight, RotateCcw } from 'lucide-react';
import type { LevelDef } from '../game/types.ts';

interface LetterModalProps {
  level: LevelDef;
  moves?: number;
  isCompletion: boolean;
  isFinalLevel: boolean;
  onClose: () => void;
  onNext: () => void;
  onReplay?: () => void;
}

export function LetterModal({
  level,
  moves,
  isCompletion,
  isFinalLevel,
  onClose,
  onNext,
  onReplay,
}: LetterModalProps) {
  const { letter } = level;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/72 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="elena-letter-title"
    >
      <div className="parchment-surface relative w-full max-w-[600px] max-h-[90vh] overflow-y-auto ruin-scroll rounded-md border border-[#967343] text-[#2e2012] p-6 sm:p-10 animate-modal-rise">
        {/* Subtle decorative corner flourishes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 border border-[#8e6d3d]/35 rounded-sm"
        />

        {/* Close Button (visible when reading from journal) */}
        {!isCompletion && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Mektubu kapat"
            className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full flex items-center justify-center text-[#5c3e20] hover:bg-[#5c3e20]/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Header with Crimson Wax Seal */}
        <div className="relative flex flex-col items-center text-center mb-6">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center mb-3 animate-seal-pulse"
            style={{
              background:
                'radial-gradient(circle at 35% 30%, #c93d35 0%, #8f1d1d 65%, #5c1010 100%)',
              boxShadow:
                '0 4px 12px rgba(72, 18, 12, 0.45), inset 0 2px 3px rgba(255, 190, 168, 0.35)',
            }}
          >
            <span className="font-display font-bold text-lg text-[#f7dfb0]">E</span>
          </div>

          <p className="text-xs tracking-wide text-[#755331] font-medium mb-1">
            {letter.dateLine}
          </p>
          <h2
            id="elena-letter-title"
            className="font-display text-xl sm:text-2xl font-semibold text-[#362210] tracking-tight"
          >
            {letter.title}
          </h2>
          {isCompletion && typeof moves === 'number' && (
            <p className="text-xs text-[#6a4b2b] mt-1.5 tabular-nums">
              Bölüm {level.chapterRoman} tamamlandı · {moves} hamle (Hedef: {level.parMoves})
            </p>
          )}
        </div>

        {/* Hairline Divider */}
        <div className="w-24 h-px bg-[#8c6838]/45 mx-auto mb-6" />

        {/* Letter Prose */}
        <div className="font-letter text-[15px] sm:text-[16.5px] leading-[1.82] text-[#352414] space-y-4">
          <p className="italic font-medium text-[#4a2e16]">{letter.salutation}</p>
          {letter.paragraphs.map((para, i) => (
            <p key={i} className="indent-4 sm:indent-6">
              {para}
            </p>
          ))}
          <p className="pt-4 text-right italic font-semibold text-[#472b14] text-base sm:text-lg">
            {letter.signature}
          </p>
        </div>

        {/* Footer Actions */}
        <div className="relative z-10 mt-8 pt-5 border-t border-[#8e6d3d]/25 flex flex-wrap items-center justify-end gap-3">
          {isCompletion ? (
            <>
              {onReplay && (
                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#4f341a] hover:bg-[#5c3e20]/10 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tekrar Oyna
                </button>
              )}
              <button
                type="button"
                onClick={onNext}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#fbf2dc] bg-[#4a2e17] hover:bg-[#5c3b1e] rounded-md shadow-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isFinalLevel ? 'Elena’ya Kavuş' : 'Sonraki Bölüm'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-semibold text-[#fbf2dc] bg-[#4a2e17] hover:bg-[#5c3b1e] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Oyuna Dön
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
