import { BookOpen, RotateCcw } from 'lucide-react';

interface ReunionEndingProps {
  totalMoves: number;
  onReadAllLetters: () => void;
  onRestart: () => void;
}

export function ReunionEnding({
  totalMoves,
  onReadAllLetters,
  onRestart,
}: ReunionEndingProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#14120c]/92 backdrop-blur-sm">
      <div className="parchment-surface relative w-full max-w-[600px] rounded-lg border border-[#b89252] p-8 sm:p-12 text-center text-[#2e2012] animate-modal-rise">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 border border-[#8e6d3d]/35 rounded-sm"
        />

        <div
          className="w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-5"
          style={{
            background: 'radial-gradient(circle at 35% 30%, #ffe69a 0%, #d4983a 70%, #8f5f1e 100%)',
            boxShadow: '0 0 32px rgba(242, 186, 78, 0.55), 0 4px 12px rgba(60, 35, 10, 0.35)',
          }}
        >
          <span className="font-display font-bold text-2xl text-[#3b2510]">H&E</span>
        </div>

        <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#362210] tracking-wide">
          Kavuşma
        </h2>
        <p className="font-letter italic text-base sm:text-lg leading-relaxed text-[#472d15] mt-4">
          Ellinci kapı ardına kadar açıldığında şelalelerin sesi bir anda hafifledi.
          Hakan fenerini indirdi; artık karanlığı aydınlatmasına gerek yoktu.
          Elena tam karşısındaydı.
        </p>

        <p className="text-xs sm:text-sm text-[#6f4f2e] mt-5 tabular-nums">
          50 Bölüm tamamlandı · 50 Mektup okundu · Toplam {totalMoves} hamle
        </p>

        <div className="relative z-10 mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReadAllLetters}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#4a2e17] border border-[#8a6537] hover:bg-[#5c3e20]/10 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            Tüm Mektupları Oku
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-[#fbf2dc] bg-[#4a2e17] hover:bg-[#5c3b1e] rounded-md shadow-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Baştan Oyna
          </button>
        </div>
      </div>
    </div>
  );
}
