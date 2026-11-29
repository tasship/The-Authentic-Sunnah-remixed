import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ENGLISH_TRANSLATORS,
  fetchAllSurahs,
  fetchSurahDetail,
} from '../services/quranApi';
import {
  EnglishTranslatorId,
  ReaderSettings,
  SurahDetail,
  SurahSummary,
} from '../types';

export const TOTAL_QURAN_VERSES = 6236;

interface MeaningChallengeModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ReaderSettings;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  completedVerseKeys: string[];
  onToggleVerse: (verseKey: string) => void;
  onMarkSurahBatch: (verseKeys: string[], completed: boolean) => void;
}

export const MeaningChallengeModal: React.FC<MeaningChallengeModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  completedVerseKeys,
  onToggleVerse,
  onMarkSurahBatch,
}) => {
  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [selectedSurah, setSelectedSurah] = useState<number>(1);
  const [surahDetail, setSurahDetail] = useState<SurahDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const completedSet = useMemo(() => new Set(completedVerseKeys), [completedVerseKeys]);
  const completedCount = completedVerseKeys.length;
  const completedPercent = useMemo(() => {
    if (completedCount <= 0) return 0;
    const raw = (completedCount / TOTAL_QURAN_VERSES) * 100;
    return raw < 1 ? Number(raw.toFixed(1)) : Math.min(100, Math.round(raw));
  }, [completedCount]);

  // Load 114 Surah directory when opened
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchAllSurahs()
      .then((list) => {
        if (active) setSurahs(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Load selected Surah English translation stream dynamically
  const loadSurah = async (surahNum: number) => {
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchSurahDetail(surahNum, {
        script: settings.quranScript,
        englishTranslator: settings.englishTranslator,
        urduTranslator: settings.urduTranslator,
        romanUrduTranslator: settings.romanUrduTranslator,
      });
      setSurahDetail(detail);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Surah meaning right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadSurah(selectedSurah);
  }, [isOpen, selectedSurah, settings.englishTranslator]);

  if (!isOpen) return null;

  const surahVerseKeys =
    surahDetail?.ayahs.map((a) => `${surahDetail.surah.number}:${a.numberInSurah}`) || [];
  const surahCompletedCount = surahVerseKeys.filter((k) => completedSet.has(k)).length;
  const allSurahCompleted =
    surahVerseKeys.length > 0 && surahCompletedCount === surahVerseKeys.length;

  const activeTranslatorLabel =
    ENGLISH_TRANSLATORS.find((t) => t.id === settings.englishTranslator)?.label ||
    ENGLISH_TRANSLATORS[0].label;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="The Meaning Challenge — English Quran Stream"
      onClick={onClose}
    >
      <div
        className="relative w-full h-full bg-[#FAF8F5] dark:bg-[#09090B] text-[#092A1B] dark:text-[#FAF6EB] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Top Header */}
        <header className="shrink-0 border-b border-[#B0891E]/25 dark:border-[#D4AF37]/25 bg-[#F9F6EE]/95 dark:bg-[#111114]/95 backdrop-blur-md px-4 sm:px-6 py-3.5 space-y-3">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close The Meaning Challenge"
                className="min-h-[42px] min-w-[42px] rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#18181B] flex items-center justify-center hover:border-[#D4AF37] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#092A1B] dark:text-[#FAF6EB] truncate">
                  The Meaning Challenge
                </h2>
                <p className="text-[11px] sm:text-xs text-[#365645] dark:text-[#CEC5AD] truncate">
                  Pure English Quran Journey (Surahs 1–114 · {activeTranslatorLabel})
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-[#365645] dark:text-[#CEC5AD] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Global Progress Metric Bar */}
          <div className="max-w-4xl mx-auto space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[#B0891E] dark:text-[#F3E5AB]">
                <span className="text-[#D4AF37]">●</span>
                <span>{completedPercent}% of Quran Meaning Completed</span>
              </span>
              <span className="text-[#365645] dark:text-[#CEC5AD]">
                {completedCount.toLocaleString()} / {TOTAL_QURAN_VERSES.toLocaleString()} verses
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E8E2D2] dark:bg-[#1F1F24] overflow-hidden border border-[#B0891E]/15 dark:border-[#D4AF37]/20">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#B0891E] via-[#D4AF37] to-[#F3E5AB] transition-all duration-300"
                style={{ width: `${Math.max(completedCount > 0 ? 1.5 : 0, completedPercent)}%` }}
              />
            </div>
          </div>

          {/* Surah Navigation & Translation Dropdown Controls */}
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2 flex-1 min-w-[230px]">
              <button
                type="button"
                disabled={selectedSurah <= 1}
                onClick={() => setSelectedSurah((s) => Math.max(1, s - 1))}
                aria-label="Previous Surah"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#18181B] flex items-center justify-center disabled:opacity-40 hover:border-[#D4AF37] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                aria-label="Select Surah for Meaning Challenge"
                value={selectedSurah}
                onChange={(e) => setSelectedSurah(Number(e.target.value))}
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#18181B] text-xs sm:text-sm font-semibold text-[#092A1B] dark:text-[#FAF6EB] focus:outline-none focus:border-[#D4AF37]"
              >
                {surahs.length > 0 ? (
                  surahs.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.englishName} — {s.englishNameTranslation} ({s.numberOfAyahs} verses)
                    </option>
                  ))
                ) : (
                  <option value={selectedSurah}>Surah {selectedSurah}</option>
                )}
              </select>

              <button
                type="button"
                disabled={selectedSurah >= 114}
                onClick={() => setSelectedSurah((s) => Math.min(114, s + 1))}
                aria-label="Next Surah"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#18181B] flex items-center justify-center disabled:opacity-40 hover:border-[#D4AF37] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="English Translation Stream"
                value={settings.englishTranslator}
                onChange={(e) =>
                  onUpdateSettings({
                    englishTranslator: e.target.value as EnglishTranslatorId,
                  })
                }
                className="min-h-[40px] px-3 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#18181B] text-xs font-semibold text-[#092A1B] dark:text-[#F3E5AB] focus:outline-none focus:border-[#D4AF37]"
              >
                {ENGLISH_TRANSLATORS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              {surahDetail && (
                <button
                  type="button"
                  onClick={() => onMarkSurahBatch(surahVerseKeys, !allSurahCompleted)}
                  className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    allSurahCompleted
                      ? 'border-[#D4AF37] bg-[#D4AF37] text-[#09090B]'
                      : 'border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#B0891E] dark:text-[#F3E5AB] hover:bg-[#D4AF37]/20'
                  }`}
                >
                  <CheckCheck className="w-4 h-4" />
                  <span>{allSurahCompleted ? 'Surah Completed' : 'Mark Surah Read'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Expansive English-Only Sequential Reading Stream (Zero Arabic Script Blocks) */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="max-w-3xl mx-auto space-y-6">
            {loading ? (
              <div className="rounded-3xl border border-[#B0891E]/20 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141417] p-10 text-center space-y-3">
                <RefreshCw className="w-7 h-7 text-[#D4AF37] animate-spin mx-auto" />
                <p className="text-sm text-[#365645] dark:text-[#CEC5AD]">
                  Loading Surah {selectedSurah} translation...
                </p>
              </div>
            ) : error || !surahDetail ? (
              <div className="rounded-3xl border border-[#D4AF37]/30 bg-white dark:bg-[#141417] p-8 text-center space-y-3">
                <p className="text-sm text-[#365645] dark:text-[#CEC5AD]">
                  {error || 'Unable to load Surah translation.'}
                </p>
                <button
                  type="button"
                  onClick={() => void loadSurah(selectedSurah)}
                  className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Surah</span>
                </button>
              </div>
            ) : (
              <>
                {/* Surah Title Banner (English Only) */}
                <div className="rounded-3xl border border-[#D4AF37]/35 bg-white dark:bg-[#141417] p-6 sm:p-8 text-center space-y-2 shadow-sm">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#B0891E] dark:text-[#D4AF37]">
                    Surah {surahDetail.surah.number} of 114 · {surahDetail.surah.revelationType} ·{' '}
                    {surahCompletedCount}/{surahDetail.surah.numberOfAyahs} Read
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#092A1B] dark:text-[#FAF6EB]">
                    {surahDetail.surah.englishName}
                  </h3>
                  <p className="text-sm text-[#365645] dark:text-[#CEC5AD]">
                    {surahDetail.surah.englishNameTranslation}
                  </p>
                  {surahDetail.surah.number !== 1 && surahDetail.surah.number !== 9 && (
                    <p className="pt-3 text-sm sm:text-base italic font-medium text-[#B0891E] dark:text-[#F3E5AB]">
                      In the Name of Allah—the Most Compassionate, Most Merciful.
                    </p>
                  )}
                </div>

                {/* Pure English Verses Separated by Clean Dividers & Small Golden Uthmani Medallions */}
                <div className="rounded-3xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141417] px-5 sm:px-8 py-3 shadow-sm divide-y divide-[#B0891E]/15 dark:divide-[#D4AF37]/15">
                  {surahDetail.ayahs.map((ayah) => {
                    const verseKey = `${surahDetail.surah.number}:${ayah.numberInSurah}`;
                    const isRead = completedSet.has(verseKey);

                    return (
                      <div
                        key={verseKey}
                        className="py-5 flex items-start gap-4 sm:gap-5 group transition-colors"
                      >
                        {/* Golden Uthmani Number Medallion */}
                        <div className="relative shrink-0 pt-0.5">
                          <span
                            aria-hidden="true"
                            className={`relative w-9 h-9 rounded-full border-2 flex items-center justify-center text-xs font-bold tabular-nums transition-all shadow-xs ${
                              isRead
                                ? 'border-[#D4AF37] bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#B0891E] text-[#09090B] shadow-[0_0_12px_rgba(212,175,55,0.4)]'
                                : 'border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[#B0891E] dark:text-[#F3E5AB]'
                            }`}
                          >
                            {ayah.numberInSurah}
                          </span>
                        </div>

                        {/* Pure English Translation Text */}
                        <div className="flex-1 min-w-0">
                          <p className="text-base sm:text-lg leading-[1.75] text-[#18201C] dark:text-[#FAF6EB] font-normal">
                            {ayah.englishText}
                          </p>
                        </div>

                        {/* Verse Completed Check Toggle */}
                        <button
                          type="button"
                          onClick={() => onToggleVerse(verseKey)}
                          aria-label={
                            isRead
                              ? `Unmark verse ${verseKey} as read`
                              : `Mark verse ${verseKey} meaning as read`
                          }
                          aria-pressed={isRead}
                          className={`shrink-0 min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                            isRead
                              ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#B0891E] dark:text-[#F3E5AB]'
                              : 'border-[#B0891E]/25 dark:border-[#D4AF37]/25 text-[#365645] dark:text-[#CEC5AD] hover:border-[#D4AF37]'
                          }`}
                        >
                          <Check className={`w-4 h-4 ${isRead ? 'stroke-[2.5]' : 'opacity-60'}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Sequential Navigation Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-6">
                  <button
                    type="button"
                    disabled={selectedSurah <= 1}
                    onClick={() => setSelectedSurah((s) => Math.max(1, s - 1))}
                    className="min-h-[44px] px-4 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141417] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40 hover:border-[#D4AF37] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous Surah</span>
                  </button>

                  {!allSurahCompleted && (
                    <button
                      type="button"
                      onClick={() => onMarkSurahBatch(surahVerseKeys, true)}
                      className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#E5C665] to-[#D4AF37] text-[#09090B] text-xs font-bold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer shadow-md"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Complete Surah {surahDetail.surah.number} Meaning</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={selectedSurah >= 114}
                    onClick={() => setSelectedSurah((s) => Math.min(114, s + 1))}
                    className="min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/45 bg-[#141417] text-[#F3E5AB] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40 hover:border-[#D4AF37] cursor-pointer"
                  >
                    <span>Next Surah</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
