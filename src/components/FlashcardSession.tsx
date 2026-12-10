import React, { useEffect, useRef, useState } from 'react';
import {
  AudioPreferences,
  Question,
  QuestionFilterGroup,
  QuestionSrsRecord,
  SrsLevel,
  SrsScheduleConfig,
} from '../types';
import { ArrowLeft, Check, Presentation, RotateCcw } from 'lucide-react';
import { ContentRenderer } from './ContentRenderer';
import AudioControlsBar from './AudioControlsBar';
import PdfViewerModal from './PdfViewerModal';
import { audioEngine, AudioStateSnapshot } from '../utils/audioEngine';
import { useLongPressSpeak } from '../utils/useLongPressSpeak';
import { RemoteCommand, RemoteStatePayload } from '../utils/remoteBridge';
import {
  clearSavedSession,
  computeNextIntervalMinutes,
  formatMinutesLabel,
  recordSrsAnswer,
  saveStudySession,
} from '../utils/srsStorage';

interface FlashcardSessionProps {
  title: string;
  chapterNumber?: number;
  filterKey: QuestionFilterGroup | 'priority';
  initialQuestions: Question[];
  resumedCompletedCount?: number;
  resumedInitialTotal?: number;
  srsRecords: Record<string, QuestionSrsRecord>;
  scheduleConfig: SrsScheduleConfig;
  onSrsUpdated: (next: Record<string, QuestionSrsRecord>) => void;
  onRemoteStateChange?: (state: RemoteStatePayload) => void;
  registerRemoteCommandHandler?: (handler: ((cmd: RemoteCommand) => void) | null) => void;
  onBack: () => void;
}

export default function FlashcardSession({
  title,
  chapterNumber,
  filterKey,
  initialQuestions,
  resumedCompletedCount = 0,
  resumedInitialTotal,
  srsRecords,
  scheduleConfig,
  onSrsUpdated,
  onRemoteStateChange,
  registerRemoteCommandHandler,
  onBack,
}: FlashcardSessionProps) {
  const [queue, setQueue] = useState<Question[]>(initialQuestions);
  const [initialTotal, setInitialTotal] = useState<number>(
    resumedInitialTotal ?? initialQuestions.length
  );
  const [completedCount, setCompletedCount] = useState<number>(resumedCompletedCount);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState<boolean>(false);
  const [keyboardHeldTarget, setKeyboardHeldTarget] = useState<'space' | 'zero' | null>(null);
  const [audioState, setAudioState] = useState<AudioStateSnapshot>(() => audioEngine.getSnapshot());

  const currentQuestion = queue[0] || null;

  useEffect(() => {
    const unsub = audioEngine.subscribe(setAudioState);
    const song = Math.random() > 0.5 ? '/song.mp3' : '/song2.mp3';
    audioEngine.startBgm(song).catch(() => {});

    return () => {
      unsub();
      audioEngine.stopSpeaking();
      audioEngine.stopBgm();
    };
  }, []);

  useEffect(() => {
    setQueue(initialQuestions);
    setInitialTotal(resumedInitialTotal ?? initialQuestions.length);
    setCompletedCount(resumedCompletedCount);
    setIsFlipped(false);
  }, [initialQuestions, resumedCompletedCount, resumedInitialTotal]);

  useEffect(() => {
    if (!currentQuestion) {
      clearSavedSession();
      return;
    }

    saveStudySession({
      mode: 'flashcard',
      title,
      chapterNumber,
      filterKey,
      queueUids: queue.map((q) => q.uid),
      initialTotal,
      completedCount,
      answersMap: {},
      updatedAt: Date.now(),
    });
  }, [queue, currentQuestion, title, chapterNumber, filterKey, initialTotal, completedCount]);

  // Auto-read question when moving to a new card
  useEffect(() => {
    if (!currentQuestion) return;
    let readTimer: ReturnType<typeof setTimeout> | null = null;
    if (audioEngine.getSnapshot().prefs.autoReadQuestion) {
      const text = currentQuestion.content.split(/(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i)[0];
      readTimer = setTimeout(() => {
        audioEngine.speakText(text).catch(() => {});
      }, 70);
    } else {
      audioEngine.stopSpeaking();
    }
    return () => {
      if (readTimer) clearTimeout(readTimer);
      audioEngine.stopSpeaking();
    };
  }, [currentQuestion?.uid]);

  // Hold Space (~0.4s) to read correct answer; Hold 0 (~0.4s) to read explanation when flipped
  useEffect(() => {
    if (!currentQuestion || isPdfModalOpen) return;

    let spaceTimer: ReturnType<typeof setTimeout> | null = null;
    let zeroTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimers = () => {
      if (spaceTimer) {
        clearTimeout(spaceTimer);
        spaceTimer = null;
      }
      if (zeroTimer) {
        clearTimeout(zeroTimer);
        zeroTimer = null;
      }
      setKeyboardHeldTarget(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (e.repeat) return;
        const cKey = currentQuestion.correct_answer?.trim().toUpperCase() || 'A';
        const cText = currentQuestion.options?.[cKey] || '';
        if (!cText) return;

        setKeyboardHeldTarget('space');
        if (spaceTimer) clearTimeout(spaceTimer);
        spaceTimer = setTimeout(() => {
          setKeyboardHeldTarget(null);
          audioEngine.unlockAndResume().catch(() => {});
          audioEngine.speakText(`Đáp án đúng: ${cKey}. ${cText}`).catch(() => {});
        }, 400);
        return;
      }

      if (e.key === '0') {
        if (e.repeat) return;
        if (!isFlipped || !currentQuestion.explanation) return;

        setKeyboardHeldTarget('zero');
        if (zeroTimer) clearTimeout(zeroTimer);
        zeroTimer = setTimeout(() => {
          setKeyboardHeldTarget(null);
          audioEngine.unlockAndResume().catch(() => {});
          audioEngine.speakText(`Giải thích: ${currentQuestion.explanation}`).catch(() => {});
        }, 400);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        if (spaceTimer) {
          clearTimeout(spaceTimer);
          spaceTimer = null;
        }
        setKeyboardHeldTarget((prev) => (prev === 'space' ? null : prev));
      } else if (e.key === '0') {
        if (zeroTimer) {
          clearTimeout(zeroTimer);
          zeroTimer = null;
        }
        setKeyboardHeldTarget((prev) => (prev === 'zero' ? null : prev));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearTimers);
    return () => {
      clearTimers();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearTimers);
    };
  }, [currentQuestion, isFlipped, isPdfModalOpen]);

  const handleUpdateAudioPrefs = (partial: Partial<AudioPreferences>) => {
    audioEngine.unlockSync();
    const updated = audioEngine.updatePrefs(partial);
    if (partial.autoReadQuestion === true && updated.autoReadQuestion && currentQuestion) {
      const text = currentQuestion.content.split(/(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i)[0];
      audioEngine.speakText(text).catch(() => {});
    } else if (partial.autoReadQuestion === false) {
      audioEngine.stopSpeaking();
    }
  };

  const frontText = currentQuestion
    ? currentQuestion.content.split(/(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i)[0]
    : '';
  const correctKey = currentQuestion?.correct_answer?.trim().toUpperCase() || 'A';
  const correctAnswerText = currentQuestion?.options?.[correctKey] || '';
  const backSpeakText = currentQuestion
    ? `Đáp án đúng: ${correctKey}. ${correctAnswerText}. ${currentQuestion.explanation || ''}`
    : '';

  const frontHold = useLongPressSpeak({
    text: frontText,
    disabled: !currentQuestion || isFlipped,
  });

  const backHold = useLongPressSpeak({
    text: backSpeakText,
    disabled: !currentQuestion || !isFlipped,
  });

  const handleFlip = () => {
    audioEngine.unlockSync();
    audioEngine.stopSpeaking();
    setIsFlipped((prev) => !prev);
  };

  const handleRate = (level: SrsLevel) => {
    if (!currentQuestion) return;
    audioEngine.unlockSync();
    audioEngine.stopSpeaking();

    const isRecallSuccess = level >= 3;
    const nextRecords = recordSrsAnswer(
      srsRecords,
      currentQuestion.uid,
      level,
      isRecallSuccess,
      scheduleConfig
    );
    onSrsUpdated(nextRecords);

    setQueue((prev) => {
      const next = [...prev];
      const current = next.shift();
      if (level === 1 && current) {
        const insertIdx = Math.min(3, next.length);
        next.splice(insertIdx, 0, current);
      }
      return next;
    });

    if (level !== 1) {
      setCompletedCount((prev) => prev + 1);
    }
    setIsFlipped(false);
  };

  // Sync Flashcard state to paired Phone Remote
  useEffect(() => {
    if (!onRemoteStateChange) return;
    if (!currentQuestion) {
      onRemoteStateChange({
        mode: 'flashcard',
        sessionTitle: title,
        questionIndex: completedCount,
        totalQuestions: initialTotal,
        questionText: '',
        options: {},
        selectedOption: null,
        correctAnswer: null,
        isCorrect: null,
        isFlipped: false,
        isFinished: initialTotal > 0,
        isSpeaking: audioState.isSpeaking,
        updatedAt: Date.now(),
      });
      return;
    }

    const prevRecord = srsRecords[currentQuestion.uid];
    const r1 = computeNextIntervalMinutes(prevRecord, 1, false, scheduleConfig);
    const r2 = computeNextIntervalMinutes(prevRecord, 2, false, scheduleConfig);
    const r3 = computeNextIntervalMinutes(prevRecord, 3, true, scheduleConfig);
    const r4 = computeNextIntervalMinutes(prevRecord, 4, true, scheduleConfig);

    onRemoteStateChange({
      mode: 'flashcard',
      sessionTitle: title,
      questionIndex: Math.min(completedCount, Math.max(initialTotal - 1, 0)),
      totalQuestions: initialTotal,
      questionId: currentQuestion.id,
      questionUid: currentQuestion.uid,
      subsection: currentQuestion.subsection || currentQuestion.knowledge_area,
      questionText: frontText,
      options: currentQuestion.options || {},
      selectedOption: null,
      correctAnswer: correctKey,
      isCorrect: null,
      explanation: currentQuestion.explanation,
      isFlipped,
      isFinished: false,
      isSpeaking: audioState.isSpeaking,
      srsIntervals: {
        1: formatMinutesLabel(r1),
        2: formatMinutesLabel(r2),
        3: formatMinutesLabel(r3),
        4: formatMinutesLabel(r4),
      },
      updatedAt: Date.now(),
    });
  }, [
    onRemoteStateChange,
    currentQuestion,
    frontText,
    correctKey,
    isFlipped,
    completedCount,
    initialTotal,
    title,
    audioState.isSpeaking,
    srsRecords,
    scheduleConfig,
  ]);

  const remoteHandlerRef = useRef<(cmd: RemoteCommand) => void>(() => {});
  remoteHandlerRef.current = (cmd: RemoteCommand) => {
    if (!currentQuestion) return;
    switch (cmd.action) {
      case 'flip_card':
        handleFlip();
        break;
      case 'rate_srs':
        handleRate(cmd.level);
        break;
      case 'speak_question':
        audioEngine.unlockAndResume().catch(() => {});
        audioEngine.speakText(frontText).catch(() => {});
        break;
      case 'speak_answer':
        if (correctAnswerText) {
          audioEngine.unlockAndResume().catch(() => {});
          audioEngine.speakText(`Đáp án đúng: ${correctKey}. ${correctAnswerText}`).catch(() => {});
        }
        break;
      case 'speak_explanation':
        if (isFlipped && currentQuestion.explanation) {
          audioEngine.unlockAndResume().catch(() => {});
          audioEngine.speakText(`Giải thích: ${currentQuestion.explanation}`).catch(() => {});
        }
        break;
      case 'stop_speak':
        audioEngine.stopSpeaking();
        break;
    }
  };

  useEffect(() => {
    if (!registerRemoteCommandHandler) return;
    registerRemoteCommandHandler((cmd) => remoteHandlerRef.current(cmd));
    return () => registerRemoteCommandHandler(null);
  }, [registerRemoteCommandHandler]);

  if (initialTotal === 0) {
    return (
      <div className="max-w-2xl mx-auto mt-6 sm:mt-8 w-full px-1 sm:px-4">
        <button
          type="button"
          onClick={onBack}
          className="mb-6 inline-flex items-center text-primary font-bold uppercase tracking-wider text-base cursor-pointer min-h-[44px]"
        >
          <ArrowLeft strokeWidth={3} className="w-5 h-5 mr-2" /> Quay lại
        </button>
        <div className="card-bauhaus bg-white p-8 sm:p-10 text-center">
          <p className="text-xl font-black uppercase text-ink">
            Không có câu hỏi phù hợp trong nhóm này
          </p>
          <p className="text-sm text-slate mt-2">
            Hãy chọn bộ lọc khác hoặc bổ sung câu hỏi vào dữ liệu chương.
          </p>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="max-w-2xl mx-auto mt-6 sm:mt-8 w-full px-1 sm:px-4">
        <div className="card-bauhaus bg-white p-6 sm:p-10 text-center">
          <div className="w-16 h-16 bg-semantic-success text-white border-4 border-ink shadow-[4px_4px_0px_#141D26] flex items-center justify-center mx-auto mb-6">
            <Check strokeWidth={4} className="w-9 h-9" />
          </div>
          <h2 className="heading-bauhaus text-2xl sm:text-3xl mb-2">HOÀN THÀNH FLASHCARD</h2>
          <p className="text-sm sm:text-base font-medium text-slate mb-8">
            Bạn đã ôn xong {initialTotal} thẻ trong phiên “{title}”. Lịch ôn SRS đã được cập nhật.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={onBack}
              className="btn-secondary w-full sm:w-auto px-6 py-3.5 text-sm cursor-pointer"
            >
              Về danh sách
            </button>
            <button
              type="button"
              onClick={() => {
                setQueue(initialQuestions);
                setInitialTotal(initialQuestions.length);
                setCompletedCount(0);
                setIsFlipped(false);
              }}
              className="btn-primary w-full sm:w-auto px-6 py-3.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={3} />
              Học lại từ đầu
            </button>
          </div>
        </div>
      </div>
    );
  }

  const prevRecord = srsRecords[currentQuestion.uid];
  const m1 = computeNextIntervalMinutes(prevRecord, 1, false, scheduleConfig);
  const m2 = computeNextIntervalMinutes(prevRecord, 2, false, scheduleConfig);
  const m3 = computeNextIntervalMinutes(prevRecord, 3, true, scheduleConfig);
  const m4 = computeNextIntervalMinutes(prevRecord, 4, true, scheduleConfig);

  const progressIndex = Math.min(completedCount + 1, Math.max(initialTotal, 1));

  return (
    <div className="max-w-3xl mx-auto w-full px-0.5 sm:px-0 pb-12">
      <AudioControlsBar
        onBack={() => {
          audioEngine.stopSpeaking();
          onBack();
        }}
        isSpeaking={audioState.isSpeaking}
        autoplayBlocked={audioState.autoplayBlocked}
        onSpeakQuestion={() => {
          if (!currentQuestion) return;
          audioEngine.unlockSync();
          audioEngine.speakText(isFlipped ? backSpeakText : frontText).catch(() => {});
        }}
        onStopSpeaking={() => audioEngine.stopSpeaking()}
        prefs={audioState.prefs}
        onUpdatePrefs={handleUpdateAudioPrefs}
        currentIndex={progressIndex}
        totalCount={initialTotal}
        showSfxToggle={false}
      />

      {/* Flashcard Surface */}
      {!isFlipped ? (
        <div
          role="button"
          tabIndex={0}
          onClick={handleFlip}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleFlip();
            }
          }}
          {...frontHold.bind}
          className={`card-bauhaus bg-white p-5 sm:p-10 min-h-[260px] sm:min-h-[320px] flex flex-col justify-between cursor-pointer select-none touch-manipulation transition-colors ${
            frontHold.isHolding ? 'ring-4 ring-primary-yellow' : ''
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 sm:pb-4 mb-5 sm:mb-6 border-b-2 border-ink/15">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate tabular-nums">
                <span className="bg-surface-soft border-2 border-ink px-2 py-0.5 text-ink font-black">
                  Q{currentQuestion.id}
                </span>
                {currentQuestion.chapterId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Chương {currentQuestion.chapterId}</span>
                  </>
                )}
                {prevRecord && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Mức {prevRecord.level}</span>
                  </>
                )}
              </div>
              <span className="text-xs font-black uppercase tracking-wider text-primary">
                Mặt trước · Câu hỏi
              </span>
            </div>

            <div className="font-bold text-base sm:text-xl leading-relaxed text-ink">
              <ContentRenderer content={frontText} />
            </div>

            {currentQuestion.image && (
              <div className="mt-5 border-2 border-ink bg-canvas p-3">
                <img
                  src={currentQuestion.image}
                  alt={`Hình minh họa câu ${currentQuestion.id}`}
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-auto mx-auto object-contain"
                />
              </div>
            )}
          </div>

          <div className="mt-8 pt-4 border-t-2 border-ink/10 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate uppercase tracking-wide">
            <span>Chạm vào thẻ để lật xem đáp án</span>
            <span>Giữ ~0.4 giây để nghe đọc</span>
          </div>
        </div>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          <div
            role="button"
            tabIndex={0}
            onClick={handleFlip}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleFlip();
              }
            }}
            {...backHold.bind}
            className={`card-bauhaus bg-white p-5 sm:p-8 cursor-pointer select-none touch-manipulation transition-colors ${
              backHold.isHolding ? 'ring-4 ring-primary-yellow' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b-2 border-ink/15">
              <span className="bg-semantic-success/15 text-semantic-success border-2 border-semantic-success px-2.5 py-0.5 text-xs font-black uppercase tracking-wider">
                Đáp án đúng: {correctKey}
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate">
                Mặt sau · Chạm để lật lại · Giữ ~0.4s để đọc
              </span>
            </div>

            <div className="space-y-2.5 mb-6">
              {Object.entries(currentQuestion.options).map(([key, text]) => {
                const isAns = key.toUpperCase() === correctKey;
                return (
                  <div
                    key={key}
                    className={`p-3 border-2 flex items-start gap-3 text-sm sm:text-base transition-colors ${
                      isAns
                        ? `border-semantic-success bg-semantic-success/10 font-bold text-ink ${
                            keyboardHeldTarget === 'space' ? 'ring-2 ring-primary-yellow' : ''
                          }`
                        : 'border-ink/15 bg-canvas text-slate'
                    }`}
                  >
                    <span className="font-black shrink-0 w-6">{key}.</span>
                    <span className="flex-1">{text}</span>
                    {isAns && <Check className="w-5 h-5 text-semantic-success shrink-0" strokeWidth={3} />}
                  </div>
                );
              })}
            </div>

            {currentQuestion.explanation && (
              <div
                className={`bg-surface-soft border-2 border-ink p-4 text-sm sm:text-[15px] leading-relaxed transition-colors ${
                  keyboardHeldTarget === 'zero' ? 'ring-2 ring-primary-yellow bg-primary-yellow/20' : ''
                }`}
              >
                <p className="font-black uppercase tracking-wider text-xs mb-2 text-ink">Giải thích</p>
                <ContentRenderer content={currentQuestion.explanation} />
                {currentQuestion.quote && (
                  <p className="mt-3 pt-3 border-t border-ink/20 text-xs sm:text-sm italic text-ink/80">
                    Trích dẫn: “{currentQuestion.quote}”
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 4-Level SRS Evaluation Bar */}
          <div className="bg-white border-2 sm:border-4 border-ink p-4 sm:p-5 shadow-[5px_5px_0px_#141D26]">
            <p className="text-xs font-black uppercase tracking-wider text-ink mb-3">
              Đánh giá mức độ ghi nhớ để hẹn lịch ôn tiếp
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => handleRate(1)}
                className="min-h-[60px] p-3 border-2 border-ink border-t-4 border-t-semantic-error bg-white hover:bg-semantic-error hover:text-white transition-colors text-left flex flex-col justify-between cursor-pointer"
              >
                <span className="text-xs font-black uppercase">1. Rất khó</span>
                <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">
                  {formatMinutesLabel(m1)} · Lặp lại
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleRate(2)}
                className="min-h-[60px] p-3 border-2 border-ink border-t-4 border-t-primary-yellow bg-white hover:bg-primary-yellow hover:text-ink transition-colors text-left flex flex-col justify-between cursor-pointer"
              >
                <span className="text-xs font-black uppercase">2. Khó</span>
                <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">{formatMinutesLabel(m2)}</span>
              </button>

              <button
                type="button"
                onClick={() => handleRate(3)}
                className="min-h-[60px] p-3 border-2 border-ink border-t-4 border-t-primary bg-white hover:bg-primary hover:text-white transition-colors text-left flex flex-col justify-between cursor-pointer"
              >
                <span className="text-xs font-black uppercase">3. Khá nhớ</span>
                <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">{formatMinutesLabel(m3)}</span>
              </button>

              <button
                type="button"
                onClick={() => handleRate(4)}
                className="min-h-[60px] p-3 border-2 border-ink border-t-4 border-t-semantic-success bg-white hover:bg-semantic-success hover:text-white transition-colors text-left flex flex-col justify-between cursor-pointer"
              >
                <span className="text-xs font-black uppercase">4. Đã thuộc</span>
                <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">{formatMinutesLabel(m4)}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {currentQuestion.chapterId &&
        currentQuestion.chapterId > 0 &&
        currentQuestion.chapterId < 100 && (
          <div className="mt-5 bg-white border-2 border-ink p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-medium text-slate">
              Xem tài liệu giáo trình Chương {currentQuestion.chapterId}
            </span>
            <button
              type="button"
              onClick={() => setIsPdfModalOpen(true)}
              className="btn-secondary px-4 py-2 flex items-center justify-center gap-2 text-xs cursor-pointer whitespace-nowrap"
            >
              <Presentation strokeWidth={2.5} className="w-4 h-4" />
              Xem giáo trình
            </button>
          </div>
        )}

      <PdfViewerModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        fileUrl={currentQuestion.chapterId ? `/slide/c${currentQuestion.chapterId}.pdf` : ''}
        title={
          currentQuestion.chapterId ? `Giáo trình Chương ${currentQuestion.chapterId}` : 'Giáo trình'
        }
      />
    </div>
  );
}
