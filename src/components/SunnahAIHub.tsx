import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  RotateCcw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { SUNNAH_AI_STARTER_TOPICS, SunnahAIStarterItem } from '../data/adabAndQuiz';
import { findSunnahAiFallback } from '../data/sunnahAiFallback';
import { ReaderSettings, SunnahAIChatMessage } from '../types';

interface SunnahAIHubProps {
  settings: ReaderSettings;
}

interface ExtendedChatMessage extends SunnahAIChatMessage {
  canRetryLive?: boolean;
  sourceQuestion?: string;
}

function splitLegacyAnswerIntoTwoStages(raw: string): {
  stage1: string;
  stage2Imams: string;
} {
  const section3Match = raw.match(/(?:^|\n)(###\s*3\.[\s\S]*?)(?=\n###\s*4\.|$)/);
  if (!section3Match) {
    return {
      stage1: raw.trim(),
      stage2Imams: '',
    };
  }

  const stage2Raw = section3Match[1].trim();
  const stage1Raw = raw
    .replace(section3Match[0], '')
    .replace(/\n###\s*4\.\s*/g, '\n### 3. ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const stage2Normalized = stage2Raw.replace(
    /^###\s*3\.\s*/m,
    '### Views & Consensus of the 4 Imams\n'
  );

  return {
    stage1: stage1Raw,
    stage2Imams: stage2Normalized.replace(
      /^### Views & Consensus of the 4 Imams\nViews of the Four Imams/i,
      '### Views & Consensus of the 4 Imams'
    ),
  };
}

function renderFormattedInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F3E5AB]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#FAF6EB]/95">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedScholarlyResponse({
  content,
  isStreaming,
}: {
  content: string;
  isStreaming?: boolean;
}) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-list`} className="space-y-2 pl-2 my-2.5">
        {listItems.map((item, idx) => (
          <li
            key={idx}
            className="text-[14.5px] leading-relaxed text-[#E5DEC9] flex items-start gap-2.5"
          >
            <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#D4AF37] shrink-0" />
            <span>{renderFormattedInline(item)}</span>
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${index}`);
      return;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      flushList(`head-${index}`);
      const headingText = line.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <div
          key={`h-${index}`}
          className="mt-5 first:mt-0 pt-3.5 first:pt-0 border-t first:border-t-0 border-[#D4AF37]/20"
        >
          <h3 className="font-display text-[15px] sm:text-base font-bold text-[#F3E5AB] flex items-center gap-2">
            <BookOpenCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>{headingText}</span>
          </h3>
        </div>
      );
      return;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2).trim());
      return;
    }

    flushList(`para-${index}`);
    blocks.push(
      <p
        key={`p-${index}`}
        className="text-[14.5px] sm:text-[15px] leading-[1.7] text-[#FAF6EB]/92 mt-2.5 first:mt-0"
      >
        {renderFormattedInline(line)}
      </p>
    );
  });

  flushList('end');

  return (
    <div className="space-y-1">
      {blocks}
      {isStreaming && (
        <span
          aria-hidden="true"
          className="inline-block w-2 h-4 ml-1 align-middle bg-[#D4AF37] animate-pulse rounded-xs"
        />
      )}
    </div>
  );
}

export const SunnahAIHub: React.FC<SunnahAIHubProps> = ({ settings }) => {
  const [messages, setMessages] = useState<ExtendedChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const handleStarterSelect = (starter: SunnahAIStarterItem) => {
    setErrorMsg(null);
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const { stage1, stage2Imams } = splitLegacyAnswerIntoTwoStages(starter.answer);

    const userMsg: ExtendedChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: starter.question,
      timestamp: now,
    };
    const assistantMsg: ExtendedChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      content: stage1,
      timestamp: now,
      isOfflineVerified: true,
      isStreaming: false,
      imamsContent: stage2Imams,
      imamsExpanded: false,
      imamsLoading: false,
      sourceQuestion: starter.question,
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
  };

  const streamSunnahAiResponse = async (
    historyForApi: { role: 'user' | 'model'; text: string }[],
    mode: 'stage1' | 'stage2_imams',
    onChunk: (accumulatedText: string) => void
  ): Promise<string> => {
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch('/api/sunnah-ai/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify({
            language: settings.translationDisplay,
            stream: true,
            mode,
            messages: historyForApi,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let fullText = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split('\n\n');
            buffer = events.pop() || '';
            for (const ev of events) {
              const line = ev
                .split('\n')
                .find((l) => l.startsWith('data:'));
              if (!line) continue;
              const rawJson = line.slice(5).trim();
              if (!rawJson) continue;
              try {
                const parsed = JSON.parse(rawJson);
                if (typeof parsed.chunk === 'string') {
                  fullText += parsed.chunk;
                  onChunk(fullText);
                }
                if (parsed.error) {
                  throw new Error(parsed.error);
                }
              } catch (parseErr) {
                if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                  // ignore malformed partial SSE chunk
                }
              }
            }
          }

          if (fullText.trim()) {
            return fullText.trim();
          }
          throw new Error('Empty stream response received.');
        }

        const payload = await res.json().catch(() => ({}));
        if (res.ok && typeof payload?.reply === 'string' && payload.reply.trim()) {
          onChunk(payload.reply.trim());
          return payload.reply.trim();
        }
        const rawErr =
          typeof payload?.error === 'string'
            ? payload.error
            : `Sunnah AI request failed (${res.status}).`;
        lastErr = new Error(rawErr);
        if (res.status === 400 || res.status === 403) break;
      } catch (e) {
        lastErr = e instanceof Error ? e : new Error('Network connection error.');
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    throw lastErr || new Error('Sunnah AI service temporarily busy.');
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nextUserMsg: ExtendedChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: now,
    };

    const streamingMsgId = `a-${Date.now() + 1}`;
    const updatedHistory = [...messages, nextUserMsg];
    setMessages([
      ...updatedHistory,
      {
        id: streamingMsgId,
        role: 'assistant',
        content: '',
        timestamp: now,
        isStreaming: true,
        imamsExpanded: false,
        imamsLoading: false,
        sourceQuestion: trimmed,
      },
    ]);
    setLoading(true);

    let receivedAnyChunk = false;

    try {
      const apiMessages = updatedHistory.map((m) => ({
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        text: m.content,
      }));

      const finalText = await streamSunnahAiResponse(apiMessages, 'stage1', (accumulated) => {
        receivedAnyChunk = true;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingMsgId
              ? { ...m, content: accumulated, isStreaming: true }
              : m
          )
        );
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === streamingMsgId
            ? { ...m, content: finalText, isStreaming: false }
            : m
        )
      );
    } catch {
      if (!receivedAnyChunk) {
        setErrorMsg(
          'Live Sunnah AI connection was busy — displaying a verified offline scholarly reference below. Tap Retry Live Answer anytime.'
        );
        const rawFallback = findSunnahAiFallback(trimmed, settings.translationDisplay);
        const { stage1, stage2Imams } = splitLegacyAnswerIntoTwoStages(rawFallback);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingMsgId
              ? {
                  ...m,
                  content: stage1,
                  imamsContent: stage2Imams,
                  isStreaming: false,
                  isOfflineVerified: true,
                  canRetryLive: true,
                  sourceQuestion: trimmed,
                }
              : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingMsgId ? { ...m, isStreaming: false } : m
          )
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPrompt(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  /**
   * Tap-to-Reveal 4 Imams Stage 2 Expansion:
   * Completely hidden & unrendered until tapped. Streams legal methodologies & consensus points
   * across Hanafi, Maliki, Shafi'i, and Hanbali right inside the glassmorphism panel.
   */
  const handleToggleFourImams = async (msgId: string) => {
    const targetMsg = messages.find((m) => m.id === msgId);
    if (!targetMsg || targetMsg.isStreaming) return;

    // Collapse if already expanded
    if (targetMsg.imamsExpanded) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, imamsExpanded: false } : m))
      );
      return;
    }

    // If Stage 2 content is already loaded (or pre-parsed from starter), reveal immediately
    if (targetMsg.imamsContent && targetMsg.imamsContent.trim().length > 0) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, imamsExpanded: true } : m))
      );
      return;
    }

    // Expand glassmorphism panel and stream Stage 2 live from Gemini
    const questionText =
      targetMsg.sourceQuestion ||
      'Explain the positions and consensus of the Four Imams on the previous question.';

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, imamsExpanded: true, imamsLoading: true, imamsContent: '' }
          : m
      )
    );

    try {
      const apiMessages: { role: 'user' | 'model'; text: string }[] = [
        { role: 'user', text: questionText },
        { role: 'model', text: targetMsg.content },
        {
          role: 'user',
          text: `Now provide Stage 2 for this exact question ("${questionText}"): summarize consensus (Ijma') and the concise legal methodologies & positions of the 4 Imams (Hanafi, Maliki, Shafi'i, Hanbali).`,
        },
      ];

      const finalImams = await streamSunnahAiResponse(
        apiMessages,
        'stage2_imams',
        (accumulated) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? { ...m, imamsExpanded: true, imamsLoading: true, imamsContent: accumulated }
                : m
            )
          );
        }
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, imamsExpanded: true, imamsLoading: false, imamsContent: finalImams }
            : m
        )
      );
    } catch {
      const fallbackRaw = findSunnahAiFallback(questionText, settings.translationDisplay);
      const { stage2Imams } = splitLegacyAnswerIntoTwoStages(fallbackRaw);
      const safeStage2 =
        stage2Imams ||
        `### Consensus (Ijma') Across the Four Schools\nAll Four Great Imams—Abu Hanifah, Malik, ash-Shafi'i, and Ahmad ibn Hanbal—stood firmly united upon the Quran, authentic Sahih Sunnah, and the consensus of the Companions.\n\n### Methodologies & Positions of the 4 Imams\n- **Hanafi (Imam Abu Hanifah):** Anchors legal rulings in Quran, Sunnah, Companion verdicts, and rigorous *Qiyas* / *Istihsan*.\n- **Maliki (Imam Malik):** Grounds rulings in revealed texts alongside the unbroken practice of Madinah (*'Amal Ahl al-Madinah*) and *Maslahah*.\n- **Shafi'i (Imam ash-Shafi'i):** Prioritizes explicit Quran and authentic Hadith text systematically through *Usul al-Fiqh*.\n- **Hanbali (Imam Ahmad ibn Hanbal):** Gives utmost precedence to explicit Hadith texts and *Athar* of the Companions.\n\n**Wallahu A'lam (And Allah knows best).**`;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, imamsExpanded: true, imamsLoading: false, imamsContent: safeStage2 }
            : m
        )
      );
    }
  };

  const handleRetryLiveMessage = async (msgId: string, question: string) => {
    if (loading) return;
    setErrorMsg(null);
    setLoading(true);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              isStreaming: true,
              imamsExpanded: false,
              imamsContent: undefined,
            }
          : m
      )
    );

    try {
      const finalText = await streamSunnahAiResponse(
        [{ role: 'user', text: question }],
        'stage1',
        (accumulated) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? {
                    ...m,
                    content: accumulated,
                    isOfflineVerified: false,
                    canRetryLive: false,
                    isStreaming: true,
                  }
                : m
            )
          );
        }
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                content: finalText,
                isOfflineVerified: false,
                canRetryLive: false,
                isStreaming: false,
                timestamp: new Date().toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              }
            : m
        )
      );
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, isStreaming: false } : m))
      );
      setErrorMsg(
        'Live AI service is still experiencing temporary high demand. Please retry again in a moment.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (msg: SunnahAIChatMessage) => {
    const textToCopy =
      msg.imamsExpanded && msg.imamsContent
        ? `${msg.content}\n\n${msg.imamsContent}`
        : msg.content;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard blocks
    }
  };

  return (
    <div className="min-h-[calc(100dvh-140px)] flex flex-col max-w-4xl mx-auto">
      {/* Minimal ChatGPT/Claude-Style Obsidian & Gold Top Bar */}
      <header className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-[#D4AF37]/20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#B0891E] text-[#09090B] flex items-center justify-center shadow-[0_0_20px_rgba(212,175,55,0.28)] shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#092A1B] dark:text-[#FAF6EB] truncate">
              Sunnah AI
            </h1>
            <p className="text-[11px] font-medium text-[#365645] dark:text-[#CEC5AD] flex items-center gap-1.5 truncate">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Quran &amp; Sahih Sunnah · Salaf Consensus · On-Demand 4 Imams</span>
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setErrorMsg(null);
            }}
            className="min-h-[38px] px-3.5 rounded-xl border border-[#D4AF37]/40 bg-[#09090B] text-[#F3E5AB] hover:bg-[#141418] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        )}
      </header>

      {/* Main Open Conversational Canvas */}
      <div className="flex-1 space-y-6 pb-8">
        {messages.length === 0 ? (
          <div className="py-6 sm:py-10 space-y-8">
            {/* Hero Greeting */}
            <div className="text-center space-y-3 max-w-2xl mx-auto">
              <div className="w-14 h-14 rounded-2xl mx-auto bg-[#09090B] border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] shadow-[0_0_32px_rgba(212,175,55,0.2)]">
                <Sparkles className="w-7 h-7" />
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#092A1B] dark:text-[#FAF6EB]">
                Ask With Authenticity &amp; Clarity
              </h2>
              <p className="text-xs sm:text-sm text-[#43574C] dark:text-[#CEC5AD] leading-relaxed">
                Every reply streams immediately with direct Quran &amp; Sahih Sunnah evidence and the
                consensus of the Salaf as-Salih—with an interactive toggle to expand the views of the 4 Imams.
              </p>
            </div>

            {/* Clean Starter Prompt Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl mx-auto">
              {SUNNAH_AI_STARTER_TOPICS.map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  onClick={() => handleStarterSelect(starter)}
                  className="group rounded-2xl border border-[#D4AF37]/25 bg-[#09090B] hover:border-[#D4AF37]/70 p-4 text-left transition-all cursor-pointer shadow-sm hover:shadow-[0_6px_24px_rgba(212,175,55,0.12)]"
                >
                  <p className="text-xs font-bold text-[#F3E5AB] group-hover:text-[#D4AF37] transition-colors">
                    {starter.label}
                  </p>
                  <p className="text-xs text-[#CEC5AD]/85 mt-1 line-clamp-2">
                    {starter.question}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6 max-w-3xl mx-auto">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-xl rounded-2xl rounded-br-sm border border-[#D4AF37]/45 bg-[#121216] text-[#FAF6EB] px-4 py-3 shadow-md">
                      <p className="text-sm sm:text-[15px] leading-relaxed font-medium">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                );
              }

              const showImamsButton = !msg.isStreaming && msg.content.trim().length > 0;

              return (
                <article key={msg.id} className="flex items-start gap-3 sm:gap-4">
                  {/* Obsidian & Gold AI Avatar */}
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#09090B] border border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <Sparkles className="w-4 h-4" />
                  </div>

                  {/* Editorial Streaming Response Column */}
                  <div className="flex-1 min-w-0 rounded-2xl border border-[#D4AF37]/25 bg-[#09090B] text-[#FAF6EB] p-4 sm:p-6 shadow-xl space-y-4">
                    {/* Header Metadata */}
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D4AF37]/15">
                      <span className="text-xs font-bold text-[#F3E5AB] flex items-center gap-1.5">
                        <span>Sunnah AI</span>
                        {msg.isOfflineVerified && (
                          <span className="text-[11px] font-medium text-[#CEC5AD]/80">
                            · Verified Reference
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[#CEC5AD]/70 tabular-nums">
                          {msg.timestamp}
                        </span>
                        {!msg.isStreaming && msg.content && (
                          <button
                            type="button"
                            onClick={() => handleCopy(msg)}
                            aria-label="Copy answer"
                            className="min-h-[30px] px-2.5 rounded-lg border border-[#D4AF37]/25 hover:border-[#D4AF37] text-[11px] font-medium text-[#CEC5AD] hover:text-[#F3E5AB] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Stage 1 Content: Immediate Stream of Quran, Sahih Sunnah & Salaf */}
                    {msg.content ? (
                      <FormattedScholarlyResponse
                        content={msg.content}
                        isStreaming={msg.isStreaming}
                      />
                    ) : (
                      <div className="flex items-center gap-2.5 py-2 text-xs text-[#CEC5AD]">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:150ms]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:300ms]" />
                        </span>
                        <span>Streaming Quran, Sahih Sunnah &amp; Salaf evidence...</span>
                      </div>
                    )}

                    {/* Stage 2 Interactive Gold-Rimmed 4 Imams Button Toggle */}
                    {showImamsButton && (
                      <div className="pt-2 space-y-3">
                        <button
                          type="button"
                          onClick={() => handleToggleFourImams(msg.id)}
                          aria-expanded={Boolean(msg.imamsExpanded)}
                          className={`min-h-[40px] px-4 py-2 rounded-full border text-xs sm:text-[13px] font-semibold inline-flex items-center gap-2 transition-all cursor-pointer ${
                            msg.imamsExpanded
                              ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F3E5AB] shadow-[0_0_20px_rgba(212,175,55,0.2)]'
                              : 'border-[#D4AF37]/60 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#F3E5AB]'
                          }`}
                        >
                          <Scale className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span>
                            Explore Views of the 4 Imams (Hanafi, Maliki, Shafi&apos;i, Hanbali)
                          </span>
                          {msg.imamsExpanded ? (
                            <ChevronUp className="w-4 h-4 text-[#D4AF37] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#D4AF37] shrink-0" />
                          )}
                        </button>

                        {/* Tap-to-Reveal Glassmorphism Panel (Completely Unrendered Until Tapped) */}
                        {msg.imamsExpanded && (
                          <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#121218]/85 backdrop-blur-xl p-4 sm:p-5 shadow-[0_12px_36px_rgba(0,0,0,0.45)] animate-fade-in">
                            {msg.imamsContent ? (
                              <FormattedScholarlyResponse
                                content={msg.imamsContent}
                                isStreaming={msg.imamsLoading}
                              />
                            ) : (
                              <div className="flex items-center gap-2.5 text-xs text-[#F3E5AB]">
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce" />
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:150ms]" />
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:300ms]" />
                                </span>
                                <span>
                                  Loading consensus &amp; methodologies of the Four Great Imams...
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.canRetryLive && msg.sourceQuestion && (
                      <div className="pt-2 border-t border-[#D4AF37]/15 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRetryLiveMessage(msg.id, msg.sourceQuestion!)}
                          disabled={loading}
                          className="min-h-[36px] px-3.5 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/12 hover:bg-[#D4AF37]/25 text-xs font-semibold text-[#F3E5AB] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Retry Live Answer</span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {errorMsg && (
          <div className="max-w-3xl mx-auto rounded-2xl border border-amber-500/45 bg-amber-500/10 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-semibold text-[#092A1B] dark:text-[#F3E5AB]">Sunnah AI Notice</p>
              <p className="text-[#365645] dark:text-[#CEC5AD] leading-relaxed">{errorMsg}</p>
            </div>
          </div>
        )}

        <div ref={scrollAnchorRef} />
      </div>

      {/* ChatGPT / Claude-Grade Floating Bottom Composer */}
      <div className="sticky bottom-16 lg:bottom-4 z-20 pt-2">
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl mx-auto rounded-2xl border border-[#D4AF37]/40 bg-[#09090B]/95 backdrop-blur-xl p-2.5 sm:p-3 flex items-end gap-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder="Message Sunnah AI..."
            className="flex-1 min-h-[42px] max-h-[140px] resize-none px-3 py-2.5 rounded-xl bg-transparent text-sm text-[#FAF6EB] placeholder:text-[#9E9785] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message to Sunnah AI"
            className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#B0891E] hover:brightness-105 disabled:opacity-40 text-[#09090B] flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-md"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
