import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Lock,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  fetchAllSurahs,
  fetchSurahDetail,
  getAyahAudioUrls,
  getReciterMeta,
  QURAN_RECITERS,
} from '../services/quranApi';
import { trackFeatureUsage } from '../services/firebaseTelemetry';
import {
  HifzStatus,
  QuranReciterId,
  ReaderSettings,
  SurahDetail,
  SurahHifzProgress,
  SurahSummary,
} from '../types';
import { toArabicIndic } from '../utils/arabic';
import { ProgressRing } from './ProgressRing';

interface HifzTrackerHubProps {
  settings: ReaderSettings;
  onUpdateSettings?: (patch: Partial<ReaderSettings>) => void;
  hifzProgress: Record<number, SurahHifzProgress>;
  onUpdateSurahHifz: (
    surahNumber: number,
    status: HifzStatus,
    memorizedAyahs: number,
    markReviewed?: boolean
  ) => void;
  initialSurahNumber?: number | null;
  initialAyahNumber?: number | null;
}

type HifzTab = 'voice' | 'progress';
type ProgressFilter = 'all' | 'memorizing' | 'memorized' | 'not_started';
type WordState = 'pending' | 'correct' | 'mistake';
type CorrectionReason = 'wrong' | 'skipped' | 'hesitation';

interface ContinuousWordItem {
  globalIndex: number;
  ayahIndex: number;
  ayahNumberInSurah: number;
  globalAyahNumber: number;
  wordIndexInAyah: number;
  rawWord: string;
  isFirstWordOfAyah: boolean;
  isLastWordOfAyah: boolean;
}

interface VerseLineBlock {
  ayahIndex: number;
  ayahNumberInSurah: number;
  globalAyahNumber: number;
  startGlobalIdx: number;
  endGlobalIdx: number;
  words: ContinuousWordItem[];
}

interface MistakeInfo {
  globalWordIndex: number;
  ayahNumberInSurah: number;
  verseStartIdx: number;
  verseEndIdx: number;
  expectedArabic: string;
  reason: CorrectionReason;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const TOTAL_QURAN_AYAHS = 6236;
const QUIET_CORRECTION_DELAY_MS = 5000; // Strict 5 continuous seconds hesitation buffer

function normalizeArabicWord(word: string): string {
  return word
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A]/g, '')
    .trim();
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

function wordsMatch(spoken: string, expected: string): boolean {
  const s = normalizeArabicWord(spoken);
  const e = normalizeArabicWord(expected);
  if (!s || !e) return false;
  if (s === e) return true;
  if (e.length >= 4 && s.length >= 3 && editDistance(s, e) <= 1) return true;
  if (e.length >= 5 && (e.endsWith(s) || s.endsWith(e)) && Math.abs(e.length - s.length) <= 1) {
    return true;
  }
  return false;
}

function formatLastReviewed(iso?: string): string {
  if (!iso) return 'Not reviewed yet';
  const diffDays = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (diffDays <= 0) return 'Reviewed today';
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}

export const HifzTrackerHub: React.FC<HifzTrackerHubProps> = ({
  settings,
  onUpdateSettings,
  hifzProgress,
  onUpdateSurahHifz,
  initialSurahNumber,
}) => {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<HifzTab>('voice');
  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all');
  const [surahSearch, setSurahSearch] = useState('');

  // Selected Surah for Continuous Listen & Reveal Flow
  const [voiceSurahNum, setVoiceSurahNum] = useState<number>(initialSurahNumber || 1);
  const [surahDetail, setSurahDetail] = useState<SurahDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Strict Listen & Reveal Word States
  const [wordStates, setWordStates] = useState<WordState[]>([]);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [mistakeInfo, setMistakeInfo] = useState<MistakeInfo | null>(null);
  const [activeCorrectionWordIdx, setActiveCorrectionWordIdx] = useState<number | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);

  // Continuous mic, audio correction, and tokenizer cursor refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const sheikhAudioRef = useRef<HTMLAudioElement | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const consumedTokensPerResultRef = useRef<Map<number, number>>(new Map());
  const userWantsMicRef = useRef(false);
  const isPausedForCorrectionRef = useRef(false);
  const cursorIndexRef = useRef(0);
  cursorIndexRef.current = cursorIndex;
  const isMountedRef = useRef(true);
  const wordRefs = useRef<Map<number, HTMLElement>>(new Map());
  const startListeningInstanceRef = useRef<() => void>(() => {});

  // Build Verse Line Blocks and Continuous Words Array across all Ayahs
  const { continuousWords, verseBlocks } = useMemo<{
    continuousWords: ContinuousWordItem[];
    verseBlocks: VerseLineBlock[];
  }>(() => {
    if (!surahDetail || !surahDetail.ayahs || surahDetail.ayahs.length === 0) {
      return { continuousWords: [], verseBlocks: [] };
    }

    const words: ContinuousWordItem[] = [];
    const blocks: VerseLineBlock[] = [];
    let globalIdx = 0;

    surahDetail.ayahs.forEach((ayah, aIdx) => {
      const rawTokens = ayah.arabicText.trim().split(/\s+/).filter(Boolean);
      const blockStart = globalIdx;
      const blockWords: ContinuousWordItem[] = [];

      rawTokens.forEach((rawWord, wIdx) => {
        const item: ContinuousWordItem = {
          globalIndex: globalIdx,
          ayahIndex: aIdx,
          ayahNumberInSurah: ayah.numberInSurah,
          globalAyahNumber: ayah.number,
          wordIndexInAyah: wIdx,
          rawWord,
          isFirstWordOfAyah: wIdx === 0,
          isLastWordOfAyah: wIdx === rawTokens.length - 1,
        };
        words.push(item);
        blockWords.push(item);
        globalIdx++;
      });

      if (blockWords.length > 0) {
        blocks.push({
          ayahIndex: aIdx,
          ayahNumberInSurah: ayah.numberInSurah,
          globalAyahNumber: ayah.number,
          startGlobalIdx: blockStart,
          endGlobalIdx: globalIdx - 1,
          words: blockWords,
        });
      }
    });

    return { continuousWords: words, verseBlocks: blocks };
  }, [surahDetail]);

  const continuousWordsRef = useRef<ContinuousWordItem[]>([]);
  continuousWordsRef.current = continuousWords;
  const verseBlocksRef = useRef<VerseLineBlock[]>([]);
  verseBlocksRef.current = verseBlocks;
  const surahDetailRef = useRef<SurahDetail | null>(null);
  surahDetailRef.current = surahDetail;
  const voiceSurahNumRef = useRef(voiceSurahNum);
  voiceSurahNumRef.current = voiceSurahNum;

  const [selectedReciterId, setSelectedReciterId] = useState<QuranReciterId>(settings.quranReciter);
  useEffect(() => {
    setSelectedReciterId(settings.quranReciter);
  }, [settings.quranReciter]);

  const reciterIdRef = useRef<QuranReciterId>(selectedReciterId);
  reciterIdRef.current = selectedReciterId;
  const reciterMeta = useMemo(() => getReciterMeta(selectedReciterId), [selectedReciterId]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Load 114 Surahs Directory
  useEffect(() => {
    let mounted = true;
    fetchAllSurahs()
      .then((list) => {
        if (mounted) setSurahs(list);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Fetch Full Surah Detail (Uthmani script for accurate Arabic word tokens)
  useEffect(() => {
    let mounted = true;
    setDetailLoading(true);
    fetchSurahDetail(voiceSurahNum, {
      script: 'uthmani',
      englishTranslator: settings.englishTranslator,
      urduTranslator: settings.urduTranslator,
      romanUrduTranslator: settings.romanUrduTranslator,
    })
      .then((detail) => {
        if (!mounted) return;
        setSurahDetail(detail);
      })
      .catch(() => {
        if (mounted) setSurahDetail(null);
      })
      .finally(() => {
        if (mounted) setDetailLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [voiceSurahNum, settings.englishTranslator, settings.urduTranslator, settings.romanUrduTranslator]);

  // Reset all words behind frosted-glass canvas on Surah change (zero ghost words)
  useEffect(() => {
    setWordStates(Array.from({ length: continuousWords.length }, () => 'pending'));
    setCursorIndex(0);
    cursorIndexRef.current = 0;
    consumedTokensPerResultRef.current.clear();
    setMistakeInfo(null);
    setActiveCorrectionWordIdx(null);
    setShowCelebration(false);
  }, [voiceSurahNum, continuousWords.length]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const teardownRecognitionHardware = useCallback(() => {
    consumedTokensPerResultRef.current.clear();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // hardware stop race
      }
      recognitionRef.current = null;
    }
  }, []);

  const stopAudioPronunciation = useCallback(() => {
    clearFallbackTimer();
    if (sheikhAudioRef.current) {
      sheikhAudioRef.current.pause();
      sheikhAudioRef.current.onended = null;
      sheikhAudioRef.current.onerror = null;
      sheikhAudioRef.current = null;
    }
    setAudioPlaying(false);
    setActiveCorrectionWordIdx(null);
  }, [clearFallbackTimer]);

  const stopListening = useCallback(() => {
    userWantsMicRef.current = false;
    isPausedForCorrectionRef.current = false;
    clearSilenceTimer();
    teardownRecognitionHardware();
    stopAudioPronunciation();
    setIsListening(false);
  }, [clearSilenceTimer, stopAudioPronunciation, teardownRecognitionHardware]);

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      clearFallbackTimer();
      stopListening();
    };
  }, [clearFallbackTimer, clearSilenceTimer, stopListening]);

  const scrollWordIntoView = useCallback((index: number) => {
    const el = wordRefs.current.get(index);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  /**
   * Automated Error / Skip / 5s-Silence Loop:
   * 1. Flags active word in sharp red outline.
   * 2. Pauses mic stream and plays the precise Ayah clip in active Sheikh's voice.
   * 3. On audio completion, automatically wipes the current verse line block's tracking state
   *    back to 'pending' and forces the user to repeat cleanly from the beginning of that verse block.
   */
  const triggerSheikhCorrection = useCallback(
    (targetWordIdx: number, reason: CorrectionReason) => {
      if (isPausedForCorrectionRef.current) return;

      const words = continuousWordsRef.current;
      const blocks = verseBlocksRef.current;
      if (targetWordIdx < 0 || targetWordIdx >= words.length) return;

      const targetWord = words[targetWordIdx];
      const targetBlock = blocks.find((b) => b.ayahIndex === targetWord.ayahIndex);
      const verseStartIdx = targetBlock ? targetBlock.startGlobalIdx : targetWordIdx;
      const verseEndIdx = targetBlock ? targetBlock.endGlobalIdx : targetWordIdx;

      clearSilenceTimer();
      isPausedForCorrectionRef.current = true;
      teardownRecognitionHardware();
      setIsListening(false);

      // Flag active word with sharp red outline while Sheikh guides
      setWordStates((prev) => {
        const next = [...prev];
        next[targetWordIdx] = 'mistake';
        return next;
      });

      setMistakeInfo({
        globalWordIndex: targetWordIdx,
        ayahNumberInSurah: targetWord.ayahNumberInSurah,
        verseStartIdx,
        verseEndIdx,
        expectedArabic: targetWord.rawWord,
        reason,
      });

      setActiveCorrectionWordIdx(targetWordIdx);
      scrollWordIntoView(targetWordIdx);

      const audioUrls = getAyahAudioUrls(
        reciterIdRef.current,
        voiceSurahNumRef.current,
        targetWord.ayahNumberInSurah,
        targetWord.globalAyahNumber
      );

      // Automatic reset of the current verse line block & reactivation without manual taps
      const finishCorrectionAndResetVerseBlock = () => {
        stopAudioPronunciation();
        if (!isMountedRef.current) return;

        // Wipe temporary tracking state for the entire current verse line block
        setWordStates((prev) => {
          const next = [...prev];
          for (let i = verseStartIdx; i <= verseEndIdx && i < next.length; i++) {
            next[i] = 'pending';
          }
          return next;
        });

        // Lock cursor strictly back to the very beginning of that verse line block
        cursorIndexRef.current = verseStartIdx;
        setCursorIndex(verseStartIdx);
        consumedTokensPerResultRef.current.clear();
        setMistakeInfo(null);
        setActiveCorrectionWordIdx(null);
        scrollWordIntoView(verseStartIdx);

        isPausedForCorrectionRef.current = false;

        // Immediately reactivate continuous ar-SA mic automatically
        if (userWantsMicRef.current && verseStartIdx < continuousWordsRef.current.length) {
          startListeningInstanceRef.current();
        }
      };

      if (!isOnline || audioUrls.length === 0) {
        clearFallbackTimer();
        fallbackTimerRef.current = window.setTimeout(finishCorrectionAndResetVerseBlock, 3000);
        return;
      }

      const tryPlayback = (idx: number) => {
        if (!isMountedRef.current) return;
        if (idx >= audioUrls.length) {
          clearFallbackTimer();
          fallbackTimerRef.current = window.setTimeout(finishCorrectionAndResetVerseBlock, 2600);
          return;
        }

        const audio = new Audio(audioUrls[idx]);
        sheikhAudioRef.current = audio;
        setAudioPlaying(true);

        audio.onended = () => {
          finishCorrectionAndResetVerseBlock();
        };

        audio.onerror = () => {
          tryPlayback(idx + 1);
        };

        audio.play().catch(() => {
          tryPlayback(idx + 1);
        });
      };

      tryPlayback(0);
    },
    [
      clearFallbackTimer,
      clearSilenceTimer,
      isOnline,
      scrollWordIntoView,
      stopAudioPronunciation,
      teardownRecognitionHardware,
    ]
  );

  // 5-Second Continuous Hesitation Timer Scheduler
  const scheduleSilenceBuffer = useCallback(() => {
    clearSilenceTimer();
    if (
      !userWantsMicRef.current ||
      isPausedForCorrectionRef.current ||
      !isMountedRef.current ||
      continuousWordsRef.current.length === 0 ||
      cursorIndexRef.current >= continuousWordsRef.current.length
    ) {
      return;
    }

    silenceTimerRef.current = window.setTimeout(() => {
      if (
        !isMountedRef.current ||
        !userWantsMicRef.current ||
        isPausedForCorrectionRef.current ||
        cursorIndexRef.current >= continuousWordsRef.current.length
      ) {
        return;
      }
      triggerSheikhCorrection(cursorIndexRef.current, 'hesitation');
    }, QUIET_CORRECTION_DELAY_MS);
  }, [clearSilenceTimer, triggerSheikhCorrection]);

  // Unlock single spoken word chronologically & enforce full verse-block completion before saving progress
  const handleWordMatchSuccess = useCallback(
    (matchedIndex: number) => {
      setWordStates((prev) => {
        const next = [...prev];
        next[matchedIndex] = 'correct';
        return next;
      });

      const nextCursor = matchedIndex + 1;
      cursorIndexRef.current = nextCursor;
      setCursorIndex(nextCursor);
      setMistakeInfo(null);
      setActiveCorrectionWordIdx(null);
      scrollWordIntoView(nextCursor);

      const words = continuousWordsRef.current;
      const currentWord = words[matchedIndex];
      if (currentWord && currentWord.isLastWordOfAyah) {
        const completedAyahsCount = currentWord.ayahNumberInSurah;
        const totalAyahs = surahDetailRef.current?.ayahs.length || 1;
        const isCompleteSurah = completedAyahsCount >= totalAyahs;

        onUpdateSurahHifz(
          voiceSurahNumRef.current,
          isCompleteSurah ? 'memorized' : 'memorizing',
          completedAyahsCount,
          true
        );

        if (isCompleteSurah) {
          setShowCelebration(true);
          stopListening();
          void trackFeatureUsage('hifz_surah_completed', 'hifz');
        }
      }
    },
    [onUpdateSurahHifz, scrollWordIntoView, stopListening]
  );

  // Continuous Arabic Audio Tokenization Engine (ar-SA)
  const startListeningInstance = useCallback(() => {
    const SpeechRecognition =
      (window as unknown as Record<string, any>).SpeechRecognition ||
      (window as unknown as Record<string, any>).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechError(
        'Continuous speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.'
      );
      return;
    }

    teardownRecognitionHardware();
    setSpeechError(null);

    try {
      const recognition: SpeechRecognitionLike = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'ar-SA';

      recognitionRef.current = recognition;
      userWantsMicRef.current = true;
      isPausedForCorrectionRef.current = false;

      scheduleSilenceBuffer();

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (isPausedForCorrectionRef.current) return;

        const allWords = continuousWordsRef.current;

        for (let r = event.resultIndex; r < event.results.length; r++) {
          const result = event.results[r];
          const isFinal = Boolean(result?.isFinal);
          const transcript = result?.[0]?.transcript || '';
          const tokens = transcript.trim().split(/\s+/).filter(Boolean);
          const startTokIdx = consumedTokensPerResultRef.current.get(r) || 0;

          let t = startTokIdx;
          while (t < tokens.length) {
            if (isPausedForCorrectionRef.current) return;
            const cur = cursorIndexRef.current;
            if (cur >= allWords.length) break;

            const expectedItem = allWords[cur];
            const token = tokens[t];

            if (!normalizeArabicWord(token)) {
              t += 1;
              consumedTokensPerResultRef.current.set(r, t);
              continue;
            }

            // 1. Exact or phonetic match on expected sequential word -> manifest immediately
            if (wordsMatch(token, expectedItem.rawWord)) {
              t += 1;
              consumedTokensPerResultRef.current.set(r, t);
              handleWordMatchSuccess(cur);
              scheduleSilenceBuffer();
              continue;
            }

            // 2. Compound ASR split check (e.g. two tokens forming one Uthmani word)
            if (t + 1 < tokens.length && wordsMatch(`${token}${tokens[t + 1]}`, expectedItem.rawWord)) {
              t += 2;
              consumedTokensPerResultRef.current.set(r, t);
              handleWordMatchSuccess(cur);
              scheduleSilenceBuffer();
              continue;
            }

            // 3. Interim trailing token still being articulated: wait for stability before judging
            if (!isFinal && t === tokens.length - 1) {
              break;
            }

            // 4. Ignore harmless immediate ASR duplicate echo of the just-matched previous word
            if (
              cur > 0 &&
              !expectedItem.isFirstWordOfAyah &&
              wordsMatch(token, allWords[cur - 1].rawWord)
            ) {
              t += 1;
              consumedTokensPerResultRef.current.set(r, t);
              scheduleSilenceBuffer();
              continue;
            }

            // 5. Check if speaker skipped ahead or crossed an Ayah boundary
            let skippedAhead = false;
            for (let lookahead = 1; lookahead <= 8 && cur + lookahead < allWords.length; lookahead++) {
              if (wordsMatch(token, allWords[cur + lookahead].rawWord)) {
                skippedAhead = true;
                break;
              }
            }

            t += 1;
            consumedTokensPerResultRef.current.set(r, t);
            triggerSheikhCorrection(cur, skippedAhead ? 'skipped' : 'wrong');
            return;
          }
        }
      };

      recognition.onerror = (ev) => {
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return;
        }
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setSpeechError('Microphone access was denied. Please grant permission in your browser.');
          stopListening();
        }
      };

      recognition.onend = () => {
        consumedTokensPerResultRef.current.clear();
        if (
          userWantsMicRef.current &&
          !isPausedForCorrectionRef.current &&
          isMountedRef.current &&
          cursorIndexRef.current < continuousWordsRef.current.length
        ) {
          try {
            recognition.start();
          } catch {
            // already active
          }
        } else {
          setIsListening(false);
        }
      };

      recognition.start();
      setIsListening(true);
      void trackFeatureUsage('hifz_continuous_recite_started', 'hifz');
    } catch {
      setSpeechError('Unable to start continuous microphone. Please verify mic permissions.');
      stopListening();
    }
  }, [
    handleWordMatchSuccess,
    scheduleSilenceBuffer,
    stopListening,
    teardownRecognitionHardware,
    triggerSheikhCorrection,
  ]);

  startListeningInstanceRef.current = startListeningInstance;

  const toggleContinuousMic = () => {
    if (isListening || audioPlaying) {
      stopListening();
    } else {
      startListeningInstance();
    }
  };

  // Floating Capsule Play/Pause Toggle for active Ayah audio preview
  const toggleCapsuleAudio = useCallback(() => {
    if (audioPlaying) {
      stopAudioPronunciation();
      if (userWantsMicRef.current && isPausedForCorrectionRef.current) {
        isPausedForCorrectionRef.current = false;
        if (cursorIndexRef.current < continuousWordsRef.current.length) {
          startListeningInstanceRef.current();
        }
      }
      return;
    }

    const words = continuousWordsRef.current;
    if (words.length === 0) return;
    const safeIdx = Math.max(0, Math.min(words.length - 1, cursorIndexRef.current));
    const targetWord = words[safeIdx];
    const audioUrls = getAyahAudioUrls(
      reciterIdRef.current,
      voiceSurahNumRef.current,
      targetWord.ayahNumberInSurah,
      targetWord.globalAyahNumber
    );
    if (!isOnline || audioUrls.length === 0) return;

    const wasMicActive = userWantsMicRef.current;
    if (wasMicActive) {
      isPausedForCorrectionRef.current = true;
      clearSilenceTimer();
      teardownRecognitionHardware();
      setIsListening(false);
    }

    scrollWordIntoView(safeIdx);

    const tryPlayback = (idx: number) => {
      if (idx >= audioUrls.length) {
        stopAudioPronunciation();
        if (wasMicActive && isMountedRef.current && userWantsMicRef.current) {
          isPausedForCorrectionRef.current = false;
          startListeningInstanceRef.current();
        }
        return;
      }

      const audio = new Audio(audioUrls[idx]);
      sheikhAudioRef.current = audio;
      setAudioPlaying(true);

      audio.onended = () => {
        stopAudioPronunciation();
        if (wasMicActive && isMountedRef.current && userWantsMicRef.current) {
          isPausedForCorrectionRef.current = false;
          startListeningInstanceRef.current();
        }
      };

      audio.onerror = () => {
        tryPlayback(idx + 1);
      };

      audio.play().catch(() => {
        tryPlayback(idx + 1);
      });
    };

    tryPlayback(0);
  }, [
    audioPlaying,
    clearSilenceTimer,
    isOnline,
    scrollWordIntoView,
    stopAudioPronunciation,
    teardownRecognitionHardware,
  ]);

  const handleResetContinuousSurah = () => {
    stopListening();
    setWordStates(Array.from({ length: continuousWords.length }, () => 'pending'));
    setCursorIndex(0);
    cursorIndexRef.current = 0;
    consumedTokensPerResultRef.current.clear();
    setMistakeInfo(null);
    setActiveCorrectionWordIdx(null);
    setShowCelebration(false);
    scrollWordIntoView(0);
  };

  const completedWordsCount = wordStates.filter((s) => s === 'correct').length;
  const totalWordsCount = continuousWords.length;
  const progressPercent =
    totalWordsCount > 0 ? Math.round((completedWordsCount / totalWordsCount) * 100) : 0;

  // Progress Tab Stats
  const memorizedSurahsCount = Object.values(hifzProgress).filter(
    (p) => p.status === 'memorized'
  ).length;
  const totalMemorizedAyahs = Object.values(hifzProgress).reduce(
    (acc, p) => acc + (p.memorizedAyahs || 0),
    0
  );
  const totalQuranProgressPct = Math.round((totalMemorizedAyahs / TOTAL_QURAN_AYAHS) * 100);

  const filteredSurahs = useMemo(() => {
    return surahs.filter((s) => {
      const q = surahSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        s.englishName.toLowerCase().includes(q) ||
        s.name.includes(q) ||
        String(s.number) === q;

      const progress = hifzProgress[s.number]?.status || 'not_started';
      if (progressFilter === 'all') return matchesSearch;
      return matchesSearch && progress === progressFilter;
    });
  }, [hifzProgress, progressFilter, surahSearch, surahs]);

  const activeBlock = useMemo(() => {
    if (verseBlocks.length === 0) return null;
    const safeIdx = Math.min(cursorIndex, Math.max(0, continuousWords.length - 1));
    const currentItem = continuousWords[safeIdx];
    if (!currentItem) return verseBlocks[verseBlocks.length - 1];
    return verseBlocks.find((b) => b.ayahIndex === currentItem.ayahIndex) || verseBlocks[0];
  }, [continuousWords, cursorIndex, verseBlocks]);

  return (
    <div className="space-y-6 pb-20">
      {/* Top Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#092A1B] dark:text-[#FAF6EB] flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#D4AF37]" />
            <span>Listen &amp; Reveal Hifz Engine</span>
          </h2>
          <p className="text-xs text-[#365645] dark:text-[#CEC5AD] mt-1">
            Words stay veiled behind dark frosted glass until accurately recited in Arabic (ar-SA)
          </p>
        </div>

        {/* Tab Buttons: Listen & Reveal | Memorization Overview */}
        <div className="inline-flex rounded-xl p-1 bg-[#F2EDE0] dark:bg-[#09090B] border border-[#B0891E]/25 dark:border-[#D4AF37]/30 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'voice'
                ? 'bg-[#D4AF37] text-[#09090B] shadow-sm'
                : 'text-[#365645] dark:text-[#CEC5AD] hover:text-[#092A1B] dark:hover:text-[#FAF6EB]'
            }`}
          >
            Listen &amp; Reveal
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('progress')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'progress'
                ? 'bg-[#D4AF37] text-[#09090B] shadow-sm'
                : 'text-[#365645] dark:text-[#CEC5AD] hover:text-[#092A1B] dark:hover:text-[#FAF6EB]'
            }`}
          >
            Memorization Overview
          </button>
        </div>
      </div>

      {activeTab === 'voice' ? (
        <div className="space-y-6">
          {/* Controls Bar: Surah Picker, Reciter Voice & Reset */}
          <div className="rounded-2xl border border-[#B0891E]/20 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141417] p-4 sm:p-5 shadow-sm space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-[#365645] dark:text-[#CEC5AD] mb-1.5">
                  Select Surah to Memorize
                </label>
                <select
                  value={voiceSurahNum}
                  onChange={(e) => {
                    stopListening();
                    setVoiceSurahNum(Number(e.target.value));
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/25 bg-[#FAF8F5] dark:bg-[#09090B] text-sm font-semibold text-[#092A1B] dark:text-[#FAF6EB] focus:outline-none focus:border-[#D4AF37]"
                >
                  {surahs.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.englishName} ({s.numberOfAyahs} Ayahs)
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-[#365645] dark:text-[#CEC5AD] mb-1.5">
                  Correction Sheikh Voice (Auto-Play on Error / 5s Pause)
                </label>
                <select
                  aria-label="Hifz Voice Correction Reciter"
                  value={selectedReciterId}
                  onChange={(e) => {
                    const newRecId = e.target.value as QuranReciterId;
                    setSelectedReciterId(newRecId);
                    reciterIdRef.current = newRecId;
                    onUpdateSettings?.({ quranReciter: newRecId });
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4AF37]/35 bg-[#FAF8F5] dark:bg-[#09090B] text-xs font-semibold text-[#092A1B] dark:text-[#FAF6EB] focus:outline-none focus:border-[#D4AF37]"
                >
                  {QURAN_RECITERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleResetContinuousSurah}
                  title="Reset Surah Recitation"
                  className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/25 bg-[#FAF8F5] dark:bg-[#09090B] text-xs font-bold text-[#365645] dark:text-[#CEC5AD] hover:border-[#D4AF37] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Recitation Progress Bar */}
            <div className="pt-2 border-t border-[#B0891E]/15 dark:border-[#D4AF37]/15 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#365645] dark:text-[#CEC5AD]">
                <span>
                  Spoken Resolution: {completedWordsCount} / {totalWordsCount} Words Revealed
                  {activeBlock ? ` · Active Verse Block: Ayah ${activeBlock.ayahNumberInSurah}` : ''}
                </span>
                <span className="tabular-nums font-bold text-[#B0891E] dark:text-[#F3E5AB]">
                  {progressPercent}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#E8E2D2] dark:bg-[#27272A] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#B0891E] via-[#D4AF37] to-[#F3E5AB] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Celebration Banner upon Full Surah Completion */}
          {showCelebration && (
            <div className="rounded-3xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37]/25 via-[#F3E5AB]/15 to-[#D4AF37]/25 p-6 text-center space-y-3 shadow-xl animate-fade-in">
              <div className="w-12 h-12 rounded-full bg-[#D4AF37] text-[#09090B] mx-auto flex items-center justify-center shadow-lg">
                <Award className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[#092A1B] dark:text-[#FAF6EB]">
                Masha&apos;Allah! Surah {surahDetail?.surah.englishName} Completed
              </h3>
              <p className="text-xs text-[#365645] dark:text-[#CEC5AD] max-w-md mx-auto">
                Every verse block was spoken accurately in order. Your memorization progress has been recorded.
              </p>
              <button
                type="button"
                onClick={() => setShowCelebration(false)}
                className="min-h-[38px] px-5 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold hover:brightness-105 cursor-pointer"
              >
                Continue
              </button>
            </div>
          )}

          {/* Frosted-Glass Listen & Reveal Reading Canvas */}
          <div className="relative rounded-3xl border border-[#D4AF37]/35 bg-[#09090C] text-[#FAF6EB] p-5 sm:p-8 md:p-10 shadow-2xl space-y-6 min-h-[520px]">
            {/* Floating Audio + Microphone Capsule */}
            <div className="sticky top-[56px] lg:top-4 z-30 flex justify-end pointer-events-none -mt-1 -mr-1">
              <div
                role="region"
                aria-label="Hifz Audio and Microphone Controls"
                className="pointer-events-auto inline-flex items-center gap-1.5 px-2 py-1.5 rounded-full backdrop-blur-md bg-zinc-950/85 border border-[#D4AF37]/50 shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
              >
                <button
                  type="button"
                  onClick={toggleCapsuleAudio}
                  disabled={!isOnline && !audioPlaying}
                  aria-label={audioPlaying ? 'Pause Sheikh audio' : 'Play current Ayah audio'}
                  title={audioPlaying ? 'Pause Sheikh Audio' : 'Play Current Ayah'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 ${
                    audioPlaying
                      ? 'bg-[#D4AF37] text-[#09090B] shadow-[0_0_12px_rgba(212,175,55,0.55)]'
                      : 'text-[#F3E5AB] hover:bg-[#D4AF37]/20'
                  }`}
                >
                  {audioPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current translate-x-[0.5px]" />
                  )}
                </button>

                <span className="h-5 w-px bg-[#D4AF37]/30" aria-hidden="true" />

                <button
                  type="button"
                  onClick={toggleContinuousMic}
                  aria-label={isListening ? 'Pause microphone' : 'Start microphone recitation'}
                  aria-pressed={isListening}
                  title={isListening ? 'Microphone Active — Tap to Mute' : 'Activate Continuous Mic'}
                  className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                    isListening
                      ? 'bg-rose-600 text-white shadow-[0_0_14px_rgba(225,29,72,0.55)]'
                      : 'bg-[#D4AF37]/15 text-[#F3E5AB] hover:bg-[#D4AF37]/30'
                  }`}
                >
                  {isListening && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border-2 border-rose-400 animate-ping opacity-60"
                    />
                  )}
                  {isListening ? (
                    <Mic className="w-4 h-4 relative z-10" />
                  ) : (
                    <MicOff className="w-4 h-4 relative z-10" />
                  )}
                </button>
              </div>
            </div>

            {/* Surah Header Block (Zero Arabic Ghost Words Before Recitation) */}
            <div className="relative text-center space-y-1.5 border-b border-[#D4AF37]/20 pb-5">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#D4AF37]">
                {surahDetail?.surah.revelationType} · Surah {voiceSurahNum} ·{' '}
                {surahDetail?.surah.numberOfAyahs} Ayahs
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#FAF6EB]">
                {surahDetail?.surah.englishName}
              </h3>
              <p className="text-xs text-[#CEC5AD]">{surahDetail?.surah.englishNameTranslation}</p>
            </div>

            {/* Automated Sheikh Guidance Banner (Zero Manual Dismissal Needed) */}
            {mistakeInfo && (
              <div
                role="status"
                aria-live="assertive"
                className="rounded-2xl border-2 border-rose-500/80 bg-rose-950/50 p-4 space-y-2 max-w-xl mx-auto animate-fade-in"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-rose-200 flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-rose-400 animate-pulse shrink-0" />
                    <span>
                      {mistakeInfo.reason === 'hesitation'
                        ? '5s Hesitation Detected'
                        : mistakeInfo.reason === 'skipped'
                          ? 'Skipped Word / Ayah Boundary'
                          : 'Recitation Mismatch'}{' '}
                      — {reciterMeta.shortLabel} Guiding Ayah {mistakeInfo.ayahNumberInSurah}
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-rose-300 shrink-0">
                    Auto-Reset Active
                  </span>
                </div>
                <p className="text-[11px] text-rose-200/85">
                  Listen to the correction. Once {reciterMeta.shortLabel} finishes, Ayah{' '}
                  {mistakeInfo.ayahNumberInSurah} will reset automatically for you to repeat from its first word.
                </p>
              </div>
            )}

            {/* Verse Line Blocks behind Uniform Dark Frosted-Glass Blur Layer */}
            {detailLoading ? (
              <div className="py-20 text-center space-y-3">
                <RefreshCw className="w-7 h-7 text-[#D4AF37] animate-spin mx-auto" />
                <p className="text-xs text-[#CEC5AD]">Preparing frosted recitation canvas...</p>
              </div>
            ) : verseBlocks.length === 0 ? (
              <div className="py-20 text-center text-sm text-[#CEC5AD]">
                Unable to load Surah words right now.
              </div>
            ) : (
              <div className="space-y-4">
                {verseBlocks.map((block) => {
                  const isBlockComplete = block.words.every(
                    (w) => wordStates[w.globalIndex] === 'correct'
                  );
                  const isBlockUntouched = block.words.every(
                    (w) => (wordStates[w.globalIndex] || 'pending') === 'pending'
                  );
                  const isBlockActive =
                    cursorIndex >= block.startGlobalIdx && cursorIndex <= block.endGlobalIdx;

                  return (
                    <div
                      key={block.ayahIndex}
                      className={`relative rounded-2xl border p-4 sm:p-6 transition-colors overflow-hidden ${
                        isBlockComplete
                          ? 'border-[#D4AF37]/50 bg-[#141418]'
                          : isBlockActive
                            ? 'border-[#D4AF37]/45 bg-[#0E0E13]'
                            : 'border-white/10 bg-[#0B0B0F]'
                      }`}
                    >
                      {/* Verse Line Block Status Row */}
                      <div className="flex items-center justify-between gap-2 mb-3 text-[11px]">
                        <span className="font-semibold text-[#D4AF37] tabular-nums">
                          Ayah {block.ayahNumberInSurah}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#CEC5AD]">
                          {isBlockComplete ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                              <span className="text-[#F3E5AB] font-semibold">100% Verified</span>
                            </>
                          ) : isBlockActive ? (
                            <span className="text-[#F3E5AB] font-semibold">
                              {isListening ? 'Listening — Speak From Start' : 'Active Verse Block'}
                            </span>
                          ) : (
                            <>
                              <Lock className="w-3 h-3 opacity-70" />
                              <span>Veiled Until Spoken</span>
                            </>
                          )}
                        </span>
                      </div>

                      {/* Arabic Verse Line Tokens */}
                      <div
                        dir="rtl"
                        className="relative w-full text-right font-arabic-quran text-2xl sm:text-3xl md:text-4xl leading-[2.4] tracking-wide flex flex-wrap items-center justify-start gap-x-2.5 gap-y-3"
                      >
                        {block.words.map((item) => {
                          const idx = item.globalIndex;
                          const st = wordStates[idx] || 'pending';
                          const isCurrentCursor = idx === cursorIndex;
                          const isFlaggedMistake =
                            st === 'mistake' || activeCorrectionWordIdx === idx;

                          // Spoken word: crisp luminous Arabic glyph
                          if (st === 'correct') {
                            return (
                              <span
                                key={idx}
                                ref={(node) => {
                                  if (node) wordRefs.current.set(idx, node);
                                  else wordRefs.current.delete(idx);
                                }}
                                className="inline-block px-1.5 py-0.5 text-[#F3E5AB] drop-shadow-[0_0_10px_rgba(212,175,55,0.45)] transition-opacity duration-200"
                              >
                                {item.rawWord}
                              </span>
                            );
                          }

                          // Flagged Error / Hesitation / Skipped word: Sharp Red Outline while Sheikh guides
                          if (isFlaggedMistake) {
                            return (
                              <span
                                key={idx}
                                ref={(node) => {
                                  if (node) wordRefs.current.set(idx, node);
                                  else wordRefs.current.delete(idx);
                                }}
                                className="inline-block px-2.5 py-0.5 rounded-xl border-2 border-rose-500 ring-2 ring-rose-500/80 bg-rose-950/85 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.55)]"
                              >
                                {item.rawWord}
                              </span>
                            );
                          }

                          // Unspoken word: Completely invisible (opacity-0) under uniform dark frosted-glass blur (25px)
                          // Zero text shape artifacts leak before recitation!
                          return (
                            <span
                              key={idx}
                              ref={(node) => {
                                if (node) wordRefs.current.set(idx, node);
                                else wordRefs.current.delete(idx);
                              }}
                              aria-hidden="true"
                              style={{
                                backdropFilter: 'blur(25px)',
                                WebkitBackdropFilter: 'blur(25px)',
                                backgroundColor: 'rgba(12, 12, 16, 0.92)',
                              }}
                              className={`relative inline-flex items-center justify-center rounded-xl px-2 py-0.5 select-none pointer-events-none border ${
                                isCurrentCursor && isListening
                                  ? 'border-[#D4AF37]/80 shadow-[0_0_14px_rgba(212,175,55,0.3)]'
                                  : 'border-white/10'
                              }`}
                            >
                              <span className="opacity-0 select-none pointer-events-none">
                                {item.rawWord}
                              </span>
                            </span>
                          );
                        })}

                        {/* Ornate Ayah Marker once block is verified */}
                        {isBlockComplete && (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F3E5AB] font-sans text-xs font-bold tabular-nums">
                            {toArabicIndic(block.ayahNumberInSurah)}
                          </span>
                        )}
                      </div>

                      {/* Uniform Full-Block Dark Frosted-Glass Blur Curtain for untouched verse blocks */}
                      {isBlockUntouched && (
                        <div
                          aria-hidden="true"
                          style={{
                            backdropFilter: 'blur(25px)',
                            WebkitBackdropFilter: 'blur(25px)',
                            backgroundColor: 'rgba(9, 9, 13, 0.90)',
                          }}
                          className="absolute inset-0 top-10 rounded-b-2xl flex items-center justify-center px-4 pointer-events-none border-t border-white/5"
                        >
                          <span className="text-xs font-medium tracking-wide text-[#CEC5AD]/80">
                            {isBlockActive && isListening
                              ? `Recite Ayah ${block.ayahNumberInSurah} aloud to reveal words sequentially...`
                              : `Hidden behind frosted glass — speak Ayah ${block.ayahNumberInSurah} to unlock`}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {speechError && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 text-center max-w-lg mx-auto">
                {speechError}
              </div>
            )}

            {/* Persistent Large Golden Microphone Toggle Anchored at Bottom Center */}
            <div className="pt-6 border-t border-[#D4AF37]/20 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={toggleContinuousMic}
                aria-label={
                  audioPlaying
                    ? 'Sheikh assisting recitation'
                    : isListening
                      ? 'Stop non-stop recitation mic'
                      : 'Start non-stop recitation mic'
                }
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-xl ${
                  audioPlaying
                    ? 'bg-[#D4AF37] text-[#09090B] ring-4 ring-[#D4AF37]/45 animate-pulse'
                    : isListening
                      ? 'bg-gradient-to-br from-rose-600 to-rose-700 text-white ring-4 ring-rose-500/40 shadow-rose-900/40'
                      : 'bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#B0891E] text-[#09090B] ring-4 ring-[#D4AF37]/30 shadow-[0_0_28px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-95'
                }`}
              >
                {audioPlaying ? (
                  <Volume2 className="w-8 h-8" />
                ) : isListening ? (
                  <MicOff className="w-8 h-8" />
                ) : (
                  <Mic className="w-8 h-8" />
                )}
              </button>

              <div className="text-center space-y-0.5">
                <p className="text-xs font-bold text-[#FAF6EB]">
                  {audioPlaying
                    ? `${reciterMeta.shortLabel} guiding correction · Verse auto-resets after audio`
                    : isListening
                      ? 'Listening (ar-SA) · Mistakes, skips & 5s pauses auto-trigger Sheikh correction'
                      : 'Tap Golden Mic to Begin Listen & Reveal'}
                </p>
                <p className="text-[11px] text-[#CEC5AD]">
                  Every word unlocks chronologically only after verified recitation
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Progress Tab: Memorization Overview & Surahs Directory */
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[#B0891E]/20 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141417] p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#365645] dark:text-[#CEC5AD]">
                  Surahs Memorized
                </p>
                <p className="font-display text-2xl font-bold text-[#092A1B] dark:text-[#FAF6EB] mt-1 tabular-nums">
                  {memorizedSurahsCount} / 114
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 flex items-center justify-center text-[#B0891E] dark:text-[#D4AF37]">
                <Award className="w-6 h-6" />
              </div>
            </div>

            <div className="rounded-2xl border border-[#B0891E]/20 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141417] p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#365645] dark:text-[#CEC5AD]">
                  Verses Memorized
                </p>
                <p className="font-display text-2xl font-bold text-[#092A1B] dark:text-[#FAF6EB] mt-1 tabular-nums">
                  {totalMemorizedAyahs} / {TOTAL_QURAN_AYAHS}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 flex items-center justify-center text-[#B0891E] dark:text-[#D4AF37]">
                <BookOpen className="w-6 h-6" />
              </div>
            </div>

            <div className="rounded-2xl border border-[#B0891E]/20 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141417] p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#365645] dark:text-[#CEC5AD]">
                  Total Quran Hifz
                </p>
                <p className="font-display text-2xl font-bold text-[#092A1B] dark:text-[#FAF6EB] mt-1 tabular-nums">
                  {totalQuranProgressPct}%
                </p>
              </div>
              <ProgressRing value={totalQuranProgressPct} max={100} size={46} strokeWidth={4} />
            </div>
          </div>

          <div className="rounded-2xl border border-[#B0891E]/20 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141417] p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#365645] dark:text-[#CEC5AD] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={surahSearch}
                  onChange={(e) => setSurahSearch(e.target.value)}
                  placeholder="Search by Surah name or number..."
                  className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-[#B0891E]/25 dark:border-[#D4AF37]/25 bg-[#FAF8F5] dark:bg-[#09090B] text-xs font-semibold text-[#092A1B] dark:text-[#FAF6EB] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="inline-flex rounded-xl p-1 bg-[#F2EDE0] dark:bg-[#09090B] border border-[#B0891E]/25 dark:border-[#D4AF37]/25 self-start sm:self-auto">
                {(['all', 'memorized', 'memorizing', 'not_started'] as ProgressFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setProgressFilter(f)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                      progressFilter === f
                        ? 'bg-[#D4AF37] text-[#09090B] font-bold shadow-xs'
                        : 'text-[#365645] dark:text-[#CEC5AD]'
                    }`}
                  >
                    {f.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              {filteredSurahs.map((surah) => {
                const prog = hifzProgress[surah.number];
                const count = prog?.memorizedAyahs || 0;
                const pct = Math.round((count / surah.numberOfAyahs) * 100);

                return (
                  <div
                    key={surah.number}
                    className="rounded-xl border border-[#B0891E]/15 dark:border-[#D4AF37]/20 bg-[#FAF8F5] dark:bg-[#09090B] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#D4AF37]/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[#D4AF37]/15 text-[#B0891E] dark:text-[#D4AF37] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {surah.number}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-display text-sm font-bold text-[#092A1B] dark:text-[#FAF6EB] truncate">
                            {surah.englishName}
                          </p>
                          <span className="font-arabic text-sm text-[#B0891E] dark:text-[#D4AF37]">
                            {surah.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#365645] dark:text-[#CEC5AD]">
                          {count} / {surah.numberOfAyahs} Ayahs ({pct}%) ·{' '}
                          {formatLastReviewed(prog?.lastReviewedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 self-end sm:self-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceSurahNum(surah.number);
                          setActiveTab('voice');
                        }}
                        className="min-h-[36px] px-3.5 rounded-lg bg-[#D4AF37] text-[#09090B] text-xs font-bold hover:brightness-105 inline-flex items-center gap-1 cursor-pointer transition-all"
                      >
                        <span>Recite</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
