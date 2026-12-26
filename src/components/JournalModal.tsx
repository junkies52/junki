import { useState } from 'react';
import { X, Lock, MailOpen, Play } from 'lucide-react';
import type { LevelDef, ProgressSave } from '../game/types.ts';

interface JournalModalProps {
  levels: LevelDef[];
  currentLevelId: number;
  progress: ProgressSave;
  initialTab?: 'chapters' | 'letters';
  onClose: () => void;
  onSelectLevel: (id: number) => void;
  onReadLetter: (id: number) => void;
}

export function JournalModal({
  levels,
  currentLevelId,
  progress,
  initialTab = 'chapters',
  onClose,
  onSelectLevel,
  onReadLetter,
}: JournalModalProps) {
  const [tab, setTab] = useState<'chapters' | 'letters'>(initialTab);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/72 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Bölümler ve Elena'nın Mektupları"
    >
      <div className="hud-frame relative w-full max-w-[780px] max-h-[86vh] flex flex-col rounded-lg overflow-hidden animate-modal-rise">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#6a5b42]/45">
          <div className="flex items-center gap-1 p-1 bg-[#161410] rounded-md border border-[#4a3f2f]">
            <button
              type="button"
              onClick={() => setTab('chapters')}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === 'chapters'
                  ? 'bg-[#6c5534] text-[#fff6df] shadow-sm'
                  : 'text-[#c2b291] hover:text-[#f5e7c6]'
              }`}
            >
              Bölümler ({Math.min(progress.highestUnlocked, levels.length)}/{levels.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('letters')}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === 'letters'
                  ? 'bg-[#6c5534] text-[#fff6df] shadow-sm'
                  : 'text-[#c2b291] hover:text-[#f5e7c6]'
              }`}
            >
              Elena’nın Mektupları ({progress.unlockedLetters.length}/{levels.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#d4c29a] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto ruin-scroll p-5 sm:p-7">
          {tab === 'chapters' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {levels.map((lvl) => {
                const unlocked = lvl.id <= progress.highestUnlocked;
                const cleared = progress.unlockedLetters.includes(lvl.id);
                const isCurrent = lvl.id === currentLevelId;
                const best = progress.bestMoves[lvl.id];

                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => unlocked && onSelectLevel(lvl.id)}
                    className={`text-left p-4 rounded-md border transition-all flex flex-col justify-between min-h-[108px] ${
                      !unlocked
                        ? 'bg-[#1a1814]/60 border-[#3a3226]/50 text-[#7d725d] cursor-not-allowed'
                        : isCurrent
                        ? 'bg-[#352d20] border-[#d9b066] text-[#f9efd3] shadow-[0_0_16px_rgba(217,176,102,0.18)] cursor-pointer'
                        : 'bg-[#25211a] border-[#594b35] text-[#ede0be] hover:border-[#b59457] hover:bg-[#2d271e] cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-display text-xs tracking-wider text-[#d1b47b]">
                          Bölüm {lvl.chapterRoman}
                        </span>
                        {!unlocked ? (
                          <Lock className="w-3.5 h-3.5 text-[#756956]" />
                        ) : cleared ? (
                          <MailOpen className="w-3.5 h-3.5 text-[#74e2f5]" />
                        ) : (
                          <Play className="w-3 h-3 text-[#d9b066]" />
                        )}
                      </div>
                      <h3 className="font-display text-sm font-semibold leading-snug">
                        {lvl.name}
                      </h3>
                      <p className="text-xs text-[#ab9b7b] mt-0.5 line-clamp-1">{lvl.subtitle}</p>
                    </div>
                    <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] tabular-nums text-[#baa884]">
                      <span>{unlocked ? (cleared ? 'Mektup açıldı' : 'Hazır') : 'Kilitli'}</span>
                      <span>
                        {typeof best === 'number' ? `En iyi: ${best}` : `Hedef: ${lvl.parMoves}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-[#6a5b42]/30">
              {levels.map((lvl) => {
                const unlocked = progress.unlockedLetters.includes(lvl.id);
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => unlocked && onReadLetter(lvl.id)}
                    className={`py-4 px-2 flex items-center justify-between gap-4 text-left transition-colors ${
                      unlocked
                        ? 'hover:bg-[#d9b066]/8 cursor-pointer'
                        : 'opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-letter text-sm sm:text-base font-medium text-[#f4e5be] truncate">
                        {unlocked ? lvl.letter.title : `${lvl.chapterRoman}. Mühürlü Mektup`}
                      </p>
                      <p className="text-xs text-[#b5a37f] mt-0.5 truncate">
                        {unlocked ? lvl.letter.dateLine : `Bölüm ${lvl.chapterRoman} tamamlandığında açılır`}
                      </p>
                    </div>
                    <div className="flex-shrink-0 text-xs font-medium text-[#d9b066] whitespace-nowrap">
                      {unlocked ? 'Oku' : 'Kilitli'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
