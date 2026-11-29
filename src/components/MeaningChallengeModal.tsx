import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Check,
  Image as ImageIcon,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ENGLISH_TRANSLATORS,
  fetchAllSurahs,
  fetchSurahDetail,
  fetchTafsirIbnKathir,
} from '../services/quranApi';
import {
  EnglishTranslatorId,
  ReaderSettings,
  SurahDetail,
  SurahSummary,
  TafsirEntry,
} from '../types';
import { ShareCardPayload } from '../utils/shareCardGenerator';
import { ShareCardModal } from './ShareCardModal';

export const TOTAL_QURAN_VERSES = 6236;
const MEANING_POS_KEY = 'tas_meaning_last_pos_v1';

interface MeaningChallengeModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ReaderSettings;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  completedVerseKeys: string[];
  onToggleVerse: (verseKey: string) => void;
  onMarkSurahBatch: (verseKeys: string[], completed: boolean) => void;
}

function loadSavedMeaningPos(): { surahNumber: number; ayahNumber: number } {
  try {
    const raw = localStorage.getItem(MEANING_POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const s = Number(parsed?.surahNumber);
      const a = Number(parsed?.ayahNumber);
      if (Number.isFinite(s) && s >= 1 && s <= 114 && Number.isFinite(a) && a >= 1) {
        return { surahNumber: s, ayahNumber: a };
      }
    }
  } catch {
    // ignore
  }
  return { surahNumber: 1, ayahNumber: 1 };
}

function saveMeaningPos(surahNumber: number, ayahNumber: number) {
  try {
    localStorage.setItem(MEANING_POS_KEY, JSON.stringify({ surahNumber, ayahNumber }));
  } catch {
    // ignore
  }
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
  const initialPos = useMemo(() => loadSavedMeaningPos(), []);
  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [selectedSurah, setSelectedSurah] = useState<number>(initialPos.surahNumber);
  const [targetAyahOnLoad, setTargetAyahOnLoad] = useState<number>(initialPos.ayahNumber);
  const [activeAyahIndex, setActiveAyahIndex] = useState<number>(0);

  const [surahDetail, setSurahDetail] = useState<SurahDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Embedded Tafsir Drawer State
  const [showTafsirDrawer, setShowTafsirDrawer] = useState(false);
  const [tafsirData, setTafsirData] = useState<TafsirEntry | null>(null);
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [tafsirError, setTafsirError] = useState<string | null>(null);

  // Embedded Share Card Modal State
  const [shareCardPayload, setShareCardPayload] = useState<ShareCardPayload | null>(null);

  const targetAyahRef = useRef(targetAyahOnLoad);
  targetAyahRef.current = targetAyahOnLoad;

  const activeTranslator: EnglishTranslatorId =
    settings.englishTranslator === 'en.sahih' ? 'en.sahih' : 'en.khattab';

  const completedSet = useMemo(() => new Set(completedVerseKeys), [completedVerseKeys]);
  const completedCount = completedVerseKeys.length;
  const completedPercent = useMemo(() => {
    if (completedCount <= 0) return 0;
    const raw = (completedCount / TOTAL_QURAN_VERSES) * 100;
    return raw < 1 ? Number(raw.toFixed(1)) : Math.min(100, Math.round(raw));
  }, [completedCount]);

  // Ensure default English translator is Clear Quran or Saheeh International when opening
  const activeTranslatorLabel =
    ENGLISH_TRANSLATORS.find((t) => t.id === activeTranslator)?.label ||
    'Dr. Mustafa Khattab (The Clear Quran)';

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

  // Load selected Surah Pure English translation stream
  const loadSurah = useCallback(
    async (surahNum: number, desiredAyah: number) => {
      setLoading(true);
      setError(null);
      try {
        const detail = await fetchSurahDetail(surahNum, {
          script: settings.quranScript,
          englishTranslator: activeTranslator,
          urduTranslator: settings.urduTranslator,
          romanUrduTranslator: settings.romanUrduTranslator,
        });
        setSurahDetail(detail);
        const safeIdx =
          desiredAyah === -1
            ? Math.max(0, detail.ayahs.length - 1)
            : Math.max(0, Math.min(detail.ayahs.length - 1, desiredAyah - 1));
        setActiveAyahIndex(safeIdx);
        const ayahNum = detail.ayahs[safeIdx]?.numberInSurah || 1;
        saveMeaningPos(detail.surah.number, ayahNum);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load Surah meaning right now.');
      } finally {
        setLoading(false);
      }
    },
    [
      activeTranslator,
      settings.quranScript,
      settings.urduTranslator,
      settings.romanUrduTranslator,
    ]
  );

  useEffect(() => {
    if (!isOpen) return;
    void loadSurah(selectedSurah, targetAyahRef.current);
  }, [isOpen, selectedSurah, activeTranslator, loadSurah]);

  // Persist current position whenever user navigates within Surah
  useEffect(() => {
    if (!isOpen || !surahDetail) return;
    const activeAyah = surahDetail.ayahs[activeAyahIndex];
    if (activeAyah) {
      saveMeaningPos(surahDetail.surah.number, activeAyah.numberInSurah);
    }
  }, [isOpen, surahDetail, activeAyahIndex]);

  const activeAyah = surahDetail?.ayahs[activeAyahIndex] || null;
  const totalAyahs = surahDetail?.ayahs.length || 0;
  const verseKey =
    surahDetail && activeAyah ? `${surahDetail.surah.number}:${activeAyah.numberInSurah}` : '';
  const isCurrentRead = verseKey ? completedSet.has(verseKey) : false;

  const handleOpenTafsir = useCallback(async () => {
    if (!surahDetail || !activeAyah) return;
    setShowTafsirDrawer(true);
    setTafsirData(null);
    setTafsirLoading(true);
    setTafsirError(null);
    try {
      const data = await fetchTafsirIbnKathir(
        surahDetail.surah.number,
        activeAyah.numberInSurah,
        'en'
      );
      setTafsirData(data);
    } catch (err) {
      setTafsirError(
        err instanceof Error ? err.message : 'Unable to fetch Tafsir Ibn Kathir.'
      );
    } finally {
      setTafsirLoading(false);
    }
  }, [surahDetail, activeAyah]);

  const handlePrev = useCallback(() => {
    if (!surahDetail) return;
    setShowTafsirDrawer(false);
    if (activeAyahIndex > 0) {
      setActiveAyahIndex((idx) => idx - 1);
    } else if (surahDetail.surah.number > 1) {
      setTargetAyahOnLoad(-1); // Jump to last verse of previous Surah
      setSelectedSurah(surahDetail.surah.number - 1);
    }
  }, [surahDetail, activeAyahIndex]);

  const handleNextAndTrack = useCallback(() => {
    if (!surahDetail || !activeAyah) return;
    setShowTafsirDrawer(false);
    const currentKey = `${surahDetail.surah.number}:${activeAyah.numberInSurah}`;
    if (!completedSet.has(currentKey)) {
      onMarkSurahBatch([currentKey], true);
    }

    if (activeAyahIndex < surahDetail.ayahs.length - 1) {
      setActiveAyahIndex((idx) => idx + 1);
    } else if (surahDetail.surah.number < 114) {
      setTargetAyahOnLoad(1);
      setSelectedSurah(surahDetail.surah.number + 1);
    }
  }, [surahDetail, activeAyah, activeAyahIndex, completedSet, onMarkSurahBatch]);

  const handleToggleDone = useCallback(() => {
    if (!verseKey) return;
    onToggleVerse(verseKey);
  }, [verseKey, onToggleVerse]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#FAF8F5] dark:bg-[#09090B] text-[#092A1B] dark:text-[#FAF6EB] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="The Meaning Challenge — Single-Card Pure English Stream"
    >
      {/* 1. Compact Top Header Bar */}
      <header className="shrink-0 border-b border-[#B0891E]/25 dark:border-[#D4AF37]/25 bg-[#F9F6EE]/95 dark:bg-[#111114]/95 backdrop-blur-md px-3 sm:px-6 py-2.5 space-y-2">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to Home Dashboard"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#18181B] flex items-center justify-center hover:border-[#D4AF37] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#092A1B] dark:text-[#FAF6EB] truncate leading-tight">
                The Meaning Challenge
              </h2>
              <p className="text-[11px] text-[#365645] dark:text-[#CEC5AD] truncate tabular-nums">
                {completedPercent}% of Quran Meaning Completed · {completedCount.toLocaleString()} /{' '}
                {TOTAL_QURAN_VERSES.toLocaleString()}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close The Meaning Challenge"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#365645] dark:text-[#CEC5AD] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Surah Selector + English Translator Toggle (Clear Quran / Saheeh International) */}
        <div className="max-w-2xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            aria-label="Select Surah for Meaning Challenge"
            value={selectedSurah}
            onChange={(e) => {
              setTargetAyahOnLoad(1);
              setSelectedSurah(Number(e.target.value));
            }}
            className="flex-1 min-h-[38px] px-3 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#18181B] text-xs font-semibold text-[#092A1B] dark:text-[#FAF6EB] focus:outline-none focus:border-[#D4AF37] cursor-pointer"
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

          <div
            role="group"
            aria-label="English Translation Edition"
            className="inline-flex rounded-xl p-0.5 bg-[#EFEAE0] dark:bg-[#18181B] border border-[#B0891E]/25 dark:border-[#D4AF37]/30 shrink-0"
          >
            <button
              type="button"
              onClick={() => onUpdateSettings({ englishTranslator: 'en.khattab' })}
              className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTranslator === 'en.khattab'
                  ? 'bg-[#D4AF37] text-[#09090B] shadow-xs'
                  : 'text-[#365645] dark:text-[#CEC5AD] hover:text-[#092A1B] dark:hover:text-[#FAF6EB]'
              }`}
            >
              The Clear Quran
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ englishTranslator: 'en.sahih' })}
              className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTranslator === 'en.sahih'
                  ? 'bg-[#D4AF37] text-[#09090B] shadow-xs'
                  : 'text-[#365645] dark:text-[#CEC5AD] hover:text-[#092A1B] dark:hover:text-[#FAF6EB]'
              }`}
            >
              Saheeh Intl
            </button>
          </div>
        </div>
      </header>

      {/* 2. Zero-Scroll Focused Single-Card Reading Workspace */}
      <main className="flex-1 min-h-0 max-w-2xl mx-auto w-full px-3 sm:px-6 py-3 sm:py-4 flex flex-col justify-between gap-2.5">
        {loading ? (
          <div className="flex-1 min-h-0 rounded-3xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141417] flex flex-col items-center justify-center p-8 text-center space-y-3 shadow-xl">
            <RefreshCw className="w-7 h-7 text-[#D4AF37] animate-spin" />
            <p className="text-sm text-[#365645] dark:text-[#CEC5AD]">
              Loading Surah {selectedSurah} English meaning...
            </p>
          </div>
        ) : error || !surahDetail || !activeAyah ? (
          <div className="flex-1 min-h-0 rounded-3xl border border-[#D4AF37]/30 bg-white dark:bg-[#141417] flex flex-col items-center justify-center p-8 text-center space-y-4 shadow-xl">
            <p className="text-sm text-[#365645] dark:text-[#CEC5AD]">
              {error || 'Unable to load Surah meaning.'}
            </p>
            <button
              type="button"
              onClick={() => void loadSurah(selectedSurah, targetAyahRef.current)}
              className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry Surah</span>
            </button>
          </div>
        ) : (
          <>
            {/* Unified Centered Single Card (Pure English Only — Zero Arabic Blocks) */}
            <section className="flex-1 min-h-0 rounded-3xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-white dark:bg-[#141417] px-5 py-4 sm:px-8 sm:py-6 shadow-2xl flex flex-col justify-between overflow-hidden">
              {/* Card Header Row */}
              <div className="shrink-0 flex items-center justify-between gap-3 pb-3 border-b border-[#B0891E]/15 dark:border-[#D4AF37]/15">
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-[#092A1B] dark:text-[#FAF6EB] truncate">
                    {surahDetail.surah.number}. {surahDetail.surah.englishName}
                  </p>
                  <p className="text-[11px] text-[#365645] dark:text-[#CEC5AD] truncate">
                    {surahDetail.surah.englishNameTranslation} · {surahDetail.surah.revelationType}
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <span className="text-xs font-bold text-[#B0891E] dark:text-[#D4AF37] tabular-nums">
                    {activeAyah.numberInSurah} / {totalAyahs}
                  </span>
                  {isCurrentRead && (
                    <span
                      title="Meaning completed"
                      className="w-6 h-6 rounded-full bg-[#D4AF37] text-[#09090B] flex items-center justify-center"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                  )}
                </div>
              </div>

              {/* Vertically Centered Pure English Translation Body */}
              <div className="flex-1 min-h-0 overflow-y-auto flex flex-col px-1 sm:px-4 py-4">
                <div className="my-auto w-full max-w-lg mx-auto flex flex-col items-center text-center gap-5">
                  {activeAyahIndex === 0 &&
                    surahDetail.surah.number !== 1 &&
                    surahDetail.surah.number !== 9 && (
                      <p className="text-xs sm:text-sm italic font-medium text-[#B0891E] dark:text-[#F3E5AB]">
                        In the Name of Allah—the Most Compassionate, Most Merciful.
                      </p>
                    )}

                  <p
                    style={{
                      fontSize: `clamp(19px, 4.8vw, 25px)`,
                    }}
                    className="leading-[1.7] font-medium text-[#18201C] dark:text-[#FAF6EB]"
                  >
                    {activeAyah.englishText}
                  </p>

                  <p className="text-xs font-medium text-[#365645] dark:text-[#CEC5AD]">
                    Quran {verseKey} · {activeTranslatorLabel}
                  </p>
                </div>
              </div>

              {/* Lower Card Margin Action Links: Tafsir Option Toggle & Share Card Trigger */}
              <div className="shrink-0 pt-3 border-t border-[#B0891E]/15 dark:border-[#D4AF37]/15 flex items-center justify-center gap-3 sm:gap-5">
                <button
                  type="button"
                  onClick={() => void handleOpenTafsir()}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/30 bg-[#FAF8F5] dark:bg-[#1B1B20] text-xs font-semibold text-[#092A1B] dark:text-[#F3E5AB] hover:border-[#D4AF37] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpenText className="w-4 h-4 text-[#B0891E] dark:text-[#D4AF37]" />
                  <span>Tafsir Ibn Kathir</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setShareCardPayload({
                      categoryLabel: 'Quran Meaning Challenge · Pure English',
                      title: `Surah ${surahDetail.surah.englishName} (${verseKey})`,
                      translationText: activeAyah.englishText,
                      reference: `Quran ${verseKey} · ${activeTranslatorLabel}`,
                      filenameSlug: `meaning-${surahDetail.surah.number}-${activeAyah.numberInSurah}`,
                    })
                  }
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/12 text-xs font-semibold text-[#B0891E] dark:text-[#F3E5AB] hover:bg-[#D4AF37] hover:text-[#09090B] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Share Card</span>
                </button>
              </div>
            </section>

            {/* 3. Pinned Bottom Button Row Navigation Controls */}
            <div className="shrink-0">
              <div className="rounded-2xl border border-[#D4AF37]/35 bg-white dark:bg-[#141417] p-2 shadow-lg grid grid-cols-3 items-stretch gap-2">
                {/* Left: Previous (←) */}
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={activeAyahIndex === 0 && surahDetail.surah.number <= 1}
                  aria-label="Previous Verse"
                  className="min-h-[50px] rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/25 bg-[#F9F6EE] dark:bg-[#09090B] text-[#092A1B] dark:text-[#FAF6EB] font-semibold text-xs sm:text-sm disabled:opacity-35 hover:border-[#D4AF37] active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="hidden sm:inline">Previous</span>
                </button>

                {/* Center: "I'm Done" Verification Toggle */}
                <button
                  type="button"
                  onClick={handleToggleDone}
                  aria-pressed={isCurrentRead}
                  className={`min-h-[50px] rounded-xl border font-display font-bold text-xs sm:text-sm active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    isCurrentRead
                      ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#B0891E] dark:text-[#F3E5AB]'
                      : 'border-[#D4AF37]/40 bg-[#0A3321] dark:bg-[#1B1B20] text-[#F3E5AB] hover:brightness-110'
                  }`}
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{isCurrentRead ? 'Verified' : "I'm Done"}</span>
                </button>

                {/* Right: Next (→) + Dynamic Progress Metric Badge */}
                <button
                  type="button"
                  onClick={handleNextAndTrack}
                  disabled={
                    surahDetail.surah.number >= 114 &&
                    activeAyahIndex >= surahDetail.ayahs.length - 1
                  }
                  aria-label="Next Verse and Mark Progress"
                  className="min-h-[50px] px-2 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#E5C665] to-[#D4AF37] text-[#09090B] font-display font-bold text-xs sm:text-sm disabled:opacity-45 hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                >
                  <span>Next</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-[#09090B]/15 text-[10px] font-bold tabular-nums">
                    {completedPercent}%
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Embedded Classical Tafsir Ibn Kathir Bottom Sheet / Drawer (Pure English) */}
      {showTafsirDrawer && surahDetail && activeAyah && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowTafsirDrawer(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Tafsir Ibn Kathir for ${verseKey}`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#D4AF37]/40 bg-[#F9F6EE] dark:bg-[#141417] text-[#092A1B] dark:text-[#FAF6EB] shadow-2xl overflow-hidden"
          >
            <div className="sm:hidden w-10 h-1.5 bg-[#B0891E]/35 rounded-full mx-auto mt-3 shrink-0" />
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-[#B0891E]/20 dark:border-[#D4AF37]/20 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-bold truncate">
                  Tafsir Ibn Kathir · {surahDetail.surah.englishName} ({verseKey})
                </h3>
                <p className="text-xs text-[#365645] dark:text-[#CEC5AD] truncate">
                  {tafsirData?.resourceName || 'Classical Quran Commentary'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTafsirDrawer(false)}
                aria-label="Close Tafsir Drawer"
                className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {/* Active English Translation Context */}
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-white dark:bg-[#09090B] p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#B0891E] dark:text-[#D4AF37]">
                  Surah {surahDetail.surah.englishName} · Ayah {activeAyah.numberInSurah}
                </p>
                <p className="text-sm sm:text-base leading-relaxed text-[#18201C] dark:text-[#FAF6EB]">
                  {activeAyah.englishText}
                </p>
              </div>

              {tafsirLoading ? (
                <div className="space-y-3 animate-pulse py-4">
                  <div className="h-4 bg-[#E8E2D2] dark:bg-[#1F1F24] rounded w-2/3" />
                  <div className="h-4 bg-[#E8E2D2] dark:bg-[#1F1F24] rounded w-full" />
                  <div className="h-4 bg-[#E8E2D2] dark:bg-[#1F1F24] rounded w-5/6" />
                </div>
              ) : tafsirError ? (
                <div className="space-y-3 py-2">
                  <p className="text-sm text-[#365645] dark:text-[#CEC5AD]">{tafsirError}</p>
                  <button
                    type="button"
                    onClick={() => void handleOpenTafsir()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
                  >
                    Retry Tafsir
                  </button>
                </div>
              ) : (
                <div
                  className="prose prose-sm max-w-none text-[#092A1B] dark:text-[#FAF6EB] [&_h1]:font-display [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-[#B0891E] dark:[&_h1]:text-[#F3E5AB] [&_h1]:mt-4 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-3 [&_p]:leading-relaxed [&_p]:mt-2.5 [&_p]:text-[#365645] dark:[&_p]:text-[#CEC5AD]"
                  dangerouslySetInnerHTML={{ __html: tafsirData?.text || '' }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Embedded Studio-Grade Image Share Card Modal */}
      <ShareCardModal payload={shareCardPayload} onClose={() => setShareCardPayload(null)} />
    </div>
  );
};
