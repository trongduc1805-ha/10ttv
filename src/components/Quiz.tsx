import React, { useState, useEffect, useRef } from 'react';
import {
  AudioPreferences,
  Chapter,
  Question,
  QuestionFilterGroup,
  QuestionSrsRecord,
  SrsLevel,
  SrsScheduleConfig,
} from '../types';
import { ArrowLeft, ArrowRight, RotateCcw, Presentation, HelpCircle, Check, X, Clock, Lock } from 'lucide-react';
import PdfViewerModal from './PdfViewerModal';
import { ContentRenderer } from './ContentRenderer';
import AudioControlsBar from './AudioControlsBar';
import { audioEngine, AudioStateSnapshot } from '../utils/audioEngine';
import { useLongPressSpeak } from '../utils/useLongPressSpeak';
import { RemoteCommand, RemoteStatePayload } from '../utils/remoteBridge';
import {
  clearSavedSession,
  computeNextIntervalMinutes,
  formatMinutesLabel,
  markWrongAttempt,
  recordSrsAnswer,
  saveStudySession,
} from '../utils/srsStorage';

interface Props {
  chapter: Chapter;
  filterKey?: QuestionFilterGroup | 'priority' | 'custom_exam';
  resumedAnswers?: Record<string, string>;
  resumedCompletedCount?: number;
  resumedInitialTotal?: number;
  srsRecords: Record<string, QuestionSrsRecord>;
  scheduleConfig: SrsScheduleConfig;
  onSrsUpdated: (next: Record<string, QuestionSrsRecord>) => void;
  onRemoteStateChange?: (state: RemoteStatePayload) => void;
  registerRemoteCommandHandler?: (handler: ((cmd: RemoteCommand) => void) | null) => void;
  onBack: () => void;
}

const shuffleQuestionOptions = (question: Question): Question => {
  if (!question.options || Object.keys(question.options).length === 0) return question;

  const entries = Object.entries(question.options);
  const originalKeys = entries.map((e) => e[0]).sort();
  const shuffledEntries = [...entries].sort(() => Math.random() - 0.5);

  const newOptions: Record<string, string> = {};
  let newCorrectAnswer = question.correct_answer;
  const oldCorrectAnswer = question.correct_answer?.trim().toUpperCase();

  shuffledEntries.forEach((entry, index) => {
    const originalKey = entry[0];
    const originalText = entry[1];
    const newKey = originalKeys[index];

    newOptions[newKey] = originalText;

    if (originalKey.toUpperCase() === oldCorrectAnswer) {
      newCorrectAnswer = newKey;
    }
  });

  return {
    ...question,
    options: newOptions,
    correct_answer: newCorrectAnswer,
  };
};

interface OptionButtonProps {
  optionKey: string;
  text: string;
  selectedOption: string | null;
  correctAnswer: string;
  isCorrect: boolean | null;
  isExamMode: boolean;
  isKeyboardHolding?: boolean;
  onSelect: (key: string) => void;
}

const OptionButton: React.FC<OptionButtonProps> = ({
  optionKey,
  text,
  selectedOption,
  correctAnswer,
  isCorrect,
  isExamMode,
  isKeyboardHolding = false,
  onSelect,
}) => {
  const hold = useLongPressSpeak({
    text: `${optionKey}. ${text}`,
  });

  if (!text) return null;

  const isSelectedOpt = selectedOption === optionKey;
  const correctKey = correctAnswer?.trim().toUpperCase();
  const isCorrectAnswerOption = optionKey.toUpperCase() === correctKey;

  let buttonClass =
    'w-full text-left px-3.5 sm:px-5 py-3 sm:py-4 rounded-none border-[2px] sm:border-[3px] transition-all flex items-center gap-3 sm:gap-4 group select-none touch-manipulation ';
  let circleClass =
    'w-8 h-8 sm:w-10 sm:h-10 border-[2px] sm:border-[3px] flex items-center justify-center font-display font-bold text-base sm:text-lg flex-shrink-0 transition-colors bg-white shadow-[2px_2px_0px_#141D26] ';
  let textClass = 'font-sans text-[15px] sm:text-base leading-snug flex-1 font-medium ';

  if (selectedOption) {
    if (isExamMode) {
      if (isSelectedOpt) {
        buttonClass += 'border-ink bg-primary/10 shadow-hard translate-x-[2px] translate-y-[2px] cursor-pointer';
        circleClass += 'border-ink bg-primary text-white';
        textClass += 'text-ink font-bold';
      } else {
        buttonClass += 'border-ink/40 bg-surface hover:border-ink cursor-pointer';
        circleClass += 'border-ink/50 text-ink group-hover:bg-primary/20';
        textClass += 'text-ink/85';
      }
    } else {
      if (isSelectedOpt && isCorrect) {
        buttonClass += 'border-ink bg-semantic-success/15 shadow-hard translate-x-[2px] translate-y-[2px]';
        circleClass += 'border-ink bg-semantic-success text-white';
        textClass += 'text-ink font-bold';
      } else if (isSelectedOpt && !isCorrect) {
        buttonClass += 'border-ink bg-semantic-error/15 shadow-hard translate-x-[2px] translate-y-[2px]';
        circleClass += 'border-ink bg-semantic-error text-white';
        textClass += 'text-ink font-bold line-through decoration-semantic-error decoration-2';
      } else if (isCorrectAnswerOption) {
        buttonClass += 'border-semantic-success border-dashed bg-semantic-success/10';
        circleClass += 'border-semantic-success text-semantic-success';
        textClass += 'text-ink font-bold';
      } else {
        buttonClass += 'border-ink/20 opacity-60 bg-surface/50';
        circleClass += 'border-ink/20 text-slate shadow-none';
        textClass += 'text-slate';
      }
    }
  } else {
    buttonClass +=
      'border-ink bg-surface shadow-hard hover:shadow-hard-hover hover:translate-x-[2px] hover:translate-y-[2px] cursor-pointer';
    circleClass += 'border-ink text-ink group-hover:bg-primary group-hover:text-white';
    textClass += 'text-ink';
  }

  if (hold.isHolding || isKeyboardHolding) {
    buttonClass += ' ring-2 ring-primary-yellow';
  }

  return (
    <button
      type="button"
      className={buttonClass}
      onClick={() => {
        if (isExamMode || !selectedOption) onSelect(optionKey);
      }}
      {...hold.bind}
    >
      <span className={circleClass}>{optionKey}</span>
      <span className={textClass}>{text}</span>

      {!isExamMode && selectedOption && isCorrectAnswerOption && (
        <div className="ml-auto flex items-center justify-center shrink-0 w-8 h-8 sm:w-9 sm:h-9 bg-semantic-success text-white border-2 border-ink">
          <Check strokeWidth={3} className="w-5 h-5" />
        </div>
      )}
      {!isExamMode && selectedOption && isSelectedOpt && !isCorrect && (
        <div className="ml-auto flex items-center justify-center shrink-0 w-8 h-8 sm:w-9 sm:h-9 bg-semantic-error text-white border-2 border-ink">
          <X strokeWidth={3} className="w-5 h-5" />
        </div>
      )}
    </button>
  );
};

export default function Quiz({
  chapter,
  filterKey = 'all',
  resumedAnswers,
  resumedCompletedCount = 0,
  resumedInitialTotal,
  srsRecords,
  scheduleConfig,
  onSrsUpdated,
  onRemoteStateChange,
  registerRemoteCommandHandler,
  onBack,
}: Props) {
  const isExamMode = chapter.chapter === 999;

  const [queue, setQueue] = useState<Question[]>([]);
  const [initialTotal, setInitialTotal] = useState<number>(
    resumedInitialTotal ?? (chapter.questions?.length || 0)
  );
  const [completedCount, setCompletedCount] = useState<number>(resumedCompletedCount);
  const [practiceCurrentQuestion, setPracticeCurrentQuestion] = useState<Question | null>(null);

  // Exam mode fixed ordered list & navigation index (so the question palette can jump freely)
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [currentExamIndex, setCurrentExamIndex] = useState<number>(0);
  const [examSubmitted, setExamSubmitted] = useState<boolean>(false);
  const [confirmSubmitPending, setConfirmSubmitPending] = useState<boolean>(false);

  const [practiceSelectedOption, setPracticeSelectedOption] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);

  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [currentPdfUrl, setCurrentPdfUrl] = useState('');
  const [showOtherWays, setShowOtherWays] = useState(false);
  const [keyboardHeldOption, setKeyboardHeldOption] = useState<string | null>(null);
  const [keyboardHoldingExplanation, setKeyboardHoldingExplanation] = useState(false);

  const [audioState, setAudioState] = useState<AudioStateSnapshot>(() => audioEngine.getSnapshot());

  const feedbackRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heldKeyTimersRef = useRef<Record<string, ReturnType<typeof setTimeout> | null>>({});
  const heldKeyTriggeredRef = useRef<Record<string, boolean>>({});

  // Exam & Session Stats
  const [examAnswers, setExamAnswers] = useState<Record<string, string>>(resumedAnswers || {});
  const [examWrongQuestions, setExamWrongQuestions] = useState<Question[]>([]);
  const [timeLeft, setTimeLeft] = useState<number | null>(chapter.timeLimit || null);
  const [startTime, setStartTime] = useState<number>(Date.now());
  const [timeSpent, setTimeSpent] = useState<number>(0);

  // Per-question time spent
  const [questionTimeSpent, setQuestionTimeSpent] = useState<Record<string, number>>({});
  const [currentQuestionStartTime, setCurrentQuestionStartTime] = useState<number>(Date.now());
  const [currentQuestionTimer, setCurrentQuestionTimer] = useState<number>(0);

  // Streak State
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);

  const currentQuestion: Question | null = isExamMode
    ? examSubmitted
      ? null
      : examQuestions[currentExamIndex] || null
    : practiceCurrentQuestion;

  const selectedOption: string | null = isExamMode
    ? currentQuestion
      ? examAnswers[currentQuestion.uid] || null
      : null
    : practiceSelectedOption;

  const totalQuestions = initialTotal;

  // Bind audio engine subscription & background music
  useEffect(() => {
    const unsub = audioEngine.subscribe(setAudioState);
    const currentSong = Math.random() > 0.5 ? '/song.mp3' : '/song2.mp3';
    audioEngine.startBgm(currentSong).catch(() => {});

    return () => {
      unsub();
      audioEngine.stopSpeaking();
      audioEngine.stopBgm();
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
      }
      Object.keys(heldKeyTimersRef.current).forEach((k) => {
        const t = heldKeyTimersRef.current[k];
        if (t) clearTimeout(t);
      });
    };
  }, [chapter.chapter]);

  // Initialize queue or examQuestions when chapter question list changes
  useEffect(() => {
    if (chapter.questions && chapter.questions.length > 0) {
      const initialList = chapter.questions.map(shuffleQuestionOptions);
      if (isExamMode) {
        setExamQuestions(initialList);
        setCurrentExamIndex(0);
        setExamSubmitted(false);
        setConfirmSubmitPending(false);
        setQueue([]);
        setPracticeCurrentQuestion(null);
      } else {
        setQueue(initialList);
        setPracticeCurrentQuestion(initialList[0]);
        setExamQuestions([]);
        setExamSubmitted(false);
      }
      setInitialTotal(resumedInitialTotal ?? initialList.length);
    } else {
      setQueue([]);
      setPracticeCurrentQuestion(null);
      setExamQuestions([]);
      setExamSubmitted(false);
      setInitialTotal(0);
    }

    setCompletedCount(resumedCompletedCount);
    setPracticeSelectedOption(null);
    setIsCorrect(null);
    setExamAnswers(resumedAnswers || {});
    setExamWrongQuestions([]);
    setTimeLeft(chapter.timeLimit || null);
    setStartTime(Date.now());
    setTimeSpent(0);
    setQuestionTimeSpent({});
    setCurrentQuestionStartTime(Date.now());
    setCurrentQuestionTimer(0);
    setStreak(0);
    setMaxStreak(0);
  }, [chapter.questions, chapter.chapter, chapter.timeLimit, isExamMode]);

  // Persist practice session progress for Resume ("Tiếp tục")
  useEffect(() => {
    if (isExamMode) return;
    if (!currentQuestion || queue.length === 0) {
      if (initialTotal > 0 && queue.length === 0 && !currentQuestion) {
        clearSavedSession();
      }
      return;
    }

    saveStudySession({
      mode: 'quiz',
      title: chapter.chapter_title || `Chương ${chapter.chapter}`,
      chapterNumber: chapter.chapter > 0 && chapter.chapter < 100 ? chapter.chapter : undefined,
      filterKey: filterKey === 'custom_exam' ? 'all' : filterKey,
      queueUids: queue.map((q) => q.uid),
      initialTotal,
      completedCount,
      answersMap: examAnswers,
      updatedAt: Date.now(),
    });
  }, [queue, currentQuestion, isExamMode, chapter, filterKey, initialTotal, completedCount, examAnswers]);

  const parseQuestionText = (text: string) => {
    if (!text) return { mainQuestion: '', otherWays: null };
    const splitStr = /(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i;
    const parts = text.split(splitStr);
    if (parts.length > 1) {
      const mainQuestion = parts[0].trim();
      const otherWays = parts.slice(1).map((p) => p.trim());
      return { mainQuestion, otherWays };
    }
    return { mainQuestion: text, otherWays: null };
  };

  const { mainQuestion, otherWays } = parseQuestionText(currentQuestion?.content || '');

  // Scroll reset + Auto-read question when advancing to a new question
  useEffect(() => {
    setShowOtherWays(false);
    if (containerRef.current && containerRef.current.parentElement) {
      containerRef.current.parentElement.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (!currentQuestion) return;

    let readTimer: ReturnType<typeof setTimeout> | null = null;
    if (audioEngine.getSnapshot().prefs.autoReadQuestion) {
      const qText = currentQuestion.content.split(/(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i)[0];
      readTimer = setTimeout(() => {
        audioEngine.speakText(qText).catch(() => {});
      }, 70);
    } else {
      audioEngine.stopSpeaking();
    }

    return () => {
      if (readTimer) clearTimeout(readTimer);
      audioEngine.stopSpeaking();
    };
  }, [currentQuestion?.uid]);

  // Scroll to SRS bar / explanation after choosing an answer in practice mode
  useEffect(() => {
    if (selectedOption && feedbackRef.current && !isExamMode) {
      setTimeout(() => {
        feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    }
  }, [selectedOption, isExamMode]);

  // Timer Effect for Custom Exam
  const finishExam = () => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    audioEngine.stopSpeaking();
    audioEngine.playSfx('/end.mp3').catch(() => {});
    setTimeSpent(Math.floor((Date.now() - startTime) / 1000));
    setExamSubmitted(true);
    setConfirmSubmitPending(false);
  };

  useEffect(() => {
    if (isExamMode && !examSubmitted && timeLeft !== null) {
      if (timeLeft > 0 && examQuestions.length > 0) {
        const timer = setInterval(() => setTimeLeft((prev) => (prev !== null ? prev - 1 : null)), 1000);
        return () => clearInterval(timer);
      } else if (timeLeft === 0 && examQuestions.length > 0) {
        finishExam();
      }
    }
  }, [isExamMode, examSubmitted, timeLeft, examQuestions.length]);

  // Current Question Timer
  useEffect(() => {
    setCurrentQuestionStartTime(Date.now());
    setCurrentQuestionTimer(0);
  }, [currentQuestion?.uid]);

  useEffect(() => {
    if (currentQuestion && (!selectedOption || isExamMode)) {
      const timer = setInterval(() => {
        setCurrentQuestionTimer(Math.floor((Date.now() - currentQuestionStartTime) / 1000));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [currentQuestion, selectedOption, isExamMode, currentQuestionStartTime]);

  useEffect(() => {
    if (!isExamMode && !currentQuestion && queue.length === 0 && timeSpent === 0 && totalQuestions > 0) {
      setTimeSpent(Math.floor((Date.now() - startTime) / 1000));
    }
  }, [isExamMode, currentQuestion, queue.length, timeSpent, startTime, totalQuestions]);

  const jumpToExamQuestion = (index: number) => {
    if (!isExamMode || index < 0 || index >= examQuestions.length) return;
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setConfirmSubmitPending(false);
    setCurrentExamIndex(index);
  };

  const advanceQueue = (repeatInSession: boolean) => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }

    audioEngine.stopSpeaking();

    setQueue((prevQueue) => {
      const newQueue = [...prevQueue];
      const finished = newQueue.shift();

      if (repeatInSession && finished) {
        const shuffledAgain = shuffleQuestionOptions(finished);
        const insertIndex = Math.min(3, newQueue.length);
        newQueue.splice(insertIndex, 0, shuffledAgain);
      } else {
        setCompletedCount((prev) => prev + 1);
      }

      if (newQueue.length > 0) {
        setPracticeCurrentQuestion(newQueue[0]);
      } else {
        setPracticeCurrentQuestion(null);
      }

      setPracticeSelectedOption(null);
      setIsCorrect(null);
      return newQueue;
    });
  };

  const handleSelectOption = (key: string) => {
    if (!currentQuestion) return;
    if (!isExamMode && practiceSelectedOption) return;

    audioEngine.unlockSync();
    setConfirmSubmitPending(false);

    const timeSpentOnThis = Math.floor((Date.now() - currentQuestionStartTime) / 1000);
    setQuestionTimeSpent((prev) => ({
      ...prev,
      [currentQuestion.uid]: (prev[currentQuestion.uid] || 0) + timeSpentOnThis,
    }));

    setExamAnswers((prev) => ({ ...prev, [currentQuestion.uid]: key }));

    if (isExamMode) {
      audioEngine.stopSpeaking();
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
      }
      if (currentExamIndex < examQuestions.length - 1) {
        const targetNext = currentExamIndex + 1;
        autoAdvanceTimerRef.current = setTimeout(() => {
          setCurrentExamIndex(targetNext);
          autoAdvanceTimerRef.current = null;
        }, 350);
      }
      return;
    }

    // Practice Mode (SRS)
    setPracticeSelectedOption(key);
    const correctKey = currentQuestion.correct_answer?.trim().toUpperCase() || '';
    const isAnswerCorrect = key.toUpperCase() === correctKey;
    setIsCorrect(isAnswerCorrect);

    if (isAnswerCorrect) {
      audioEngine.stopSpeaking();

      const newStreak = streak + 1;
      setStreak(newStreak);
      setMaxStreak((prev) => Math.max(prev, newStreak));

      if (newStreak === 5 || newStreak === 7 || (newStreak >= 10 && newStreak % 5 === 0)) {
        audioEngine.playSfx('/streak5.mp3').catch(() => {});
      } else {
        audioEngine.playSfx(timeSpentOnThis < 5 ? '/true2.mp3' : '/true.mp3').catch(() => {});
      }
    } else {
      setStreak(0);
      audioEngine.playSfx('/false.mp3').catch(() => {});

      const nextRecords = markWrongAttempt(srsRecords, currentQuestion.uid, scheduleConfig);
      onSrsUpdated(nextRecords);

      const correctOptText = currentQuestion.options?.[correctKey];
      if (correctOptText) {
        audioEngine.speakText(`${correctKey}. ${correctOptText}`).catch(() => {});
      }

      setExamWrongQuestions((prev) => {
        if (!prev.find((q) => q.uid === currentQuestion.uid)) {
          return [...prev, currentQuestion];
        }
        return prev;
      });
    }
  };

  const handleRateSrs = (level: SrsLevel) => {
    if (!currentQuestion || isCorrect === null) return;
    if (!isCorrect && level > 2) return;

    audioEngine.unlockSync();

    const nextRecords = recordSrsAnswer(
      srsRecords,
      currentQuestion.uid,
      level,
      isCorrect,
      scheduleConfig,
      Date.now(),
      !isCorrect
    );
    onSrsUpdated(nextRecords);

    advanceQueue(level === 1);
  };

  const handleUpdateAudioPrefs = (partial: Partial<AudioPreferences>) => {
    audioEngine.unlockSync();
    const updated = audioEngine.updatePrefs(partial);
    if (partial.autoReadQuestion === true && updated.autoReadQuestion && currentQuestion) {
      const qText = currentQuestion.content.split(/(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i)[0];
      audioEngine.speakText(qText).catch(() => {});
    } else if (partial.autoReadQuestion === false) {
      audioEngine.stopSpeaking();
    }
  };

  const handleManualSpeakQuestion = () => {
    if (!currentQuestion) return;
    audioEngine.unlockSync();
    audioEngine.speakText(mainQuestion).catch(() => {});
  };

  // Sync live Quiz / Exam state to any paired Phone Remote
  useEffect(() => {
    if (!onRemoteStateChange) return;
    if (!currentQuestion) {
      onRemoteStateChange({
        mode: isExamMode ? 'exam' : 'quiz',
        sessionTitle: chapter.chapter_title || `Chương ${chapter.chapter}`,
        questionIndex: isExamMode ? currentExamIndex : completedCount,
        totalQuestions,
        questionText: '',
        options: {},
        selectedOption: null,
        correctAnswer: null,
        isCorrect: null,
        isFinished: totalQuestions > 0 && (isExamMode ? examSubmitted : queue.length === 0),
        isSpeaking: audioState.isSpeaking,
        updatedAt: Date.now(),
      });
      return;
    }

    const prevRecord = srsRecords[currentQuestion.uid];
    const m1 = computeNextIntervalMinutes(prevRecord, 1, false, scheduleConfig);
    const m2 = computeNextIntervalMinutes(prevRecord, 2, false, scheduleConfig);
    const m3 = computeNextIntervalMinutes(prevRecord, 3, true, scheduleConfig);
    const m4 = computeNextIntervalMinutes(prevRecord, 4, true, scheduleConfig);

    onRemoteStateChange({
      mode: isExamMode ? 'exam' : 'quiz',
      sessionTitle: chapter.chapter_title || `Chương ${chapter.chapter}`,
      questionIndex: isExamMode ? currentExamIndex : Math.min(completedCount, Math.max(totalQuestions - 1, 0)),
      totalQuestions,
      questionId: currentQuestion.id,
      questionUid: currentQuestion.uid,
      subsection: currentQuestion.subsection || currentQuestion.knowledge_area,
      questionText: mainQuestion,
      options: currentQuestion.options || {},
      selectedOption,
      correctAnswer: currentQuestion.correct_answer || null,
      isCorrect: isExamMode ? null : isCorrect,
      explanation: currentQuestion.explanation,
      isFinished: false,
      isSpeaking: audioState.isSpeaking,
      srsIntervals: {
        1: formatMinutesLabel(m1),
        2: formatMinutesLabel(m2),
        3: formatMinutesLabel(m3),
        4: formatMinutesLabel(m4),
      },
      updatedAt: Date.now(),
    });
  }, [
    onRemoteStateChange,
    currentQuestion,
    mainQuestion,
    selectedOption,
    isCorrect,
    isExamMode,
    examSubmitted,
    currentExamIndex,
    completedCount,
    totalQuestions,
    queue.length,
    chapter.chapter,
    chapter.chapter_title,
    audioState.isSpeaking,
    srsRecords,
    scheduleConfig,
  ]);

  // Execute incoming commands from paired Phone Remote using latest state refs
  const remoteHandlerRef = useRef<(cmd: RemoteCommand) => void>(() => {});
  remoteHandlerRef.current = (cmd: RemoteCommand) => {
    if (!currentQuestion) return;
    switch (cmd.action) {
      case 'select_option':
        if (currentQuestion.options?.[cmd.optionKey]) {
          handleSelectOption(cmd.optionKey);
        }
        break;
      case 'rate_srs':
        if (!isExamMode && selectedOption && isCorrect !== null) {
          handleRateSrs(cmd.level);
        }
        break;
      case 'next_question':
        if (isExamMode) jumpToExamQuestion(currentExamIndex + 1);
        break;
      case 'prev_question':
        if (isExamMode) jumpToExamQuestion(currentExamIndex - 1);
        break;
      case 'jump_question':
        if (isExamMode) jumpToExamQuestion(cmd.index);
        break;
      case 'submit_exam':
        if (isExamMode && !examSubmitted) finishExam();
        break;
      case 'speak_question':
        audioEngine.unlockAndResume().catch(() => {});
        audioEngine.speakText(mainQuestion).catch(() => {});
        break;
      case 'speak_option': {
        const text = currentQuestion.options?.[cmd.optionKey];
        if (text) {
          audioEngine.unlockAndResume().catch(() => {});
          audioEngine.speakText(`${cmd.optionKey}. ${text}`).catch(() => {});
        }
        break;
      }
      case 'speak_answer': {
        const cKey = currentQuestion.correct_answer?.trim().toUpperCase() || '';
        const cText = currentQuestion.options?.[cKey];
        const revealed = !isExamMode && Boolean(practiceSelectedOption);
        const payload =
          revealed && cText
            ? `Đáp án đúng: ${cKey}. ${cText}`
            : Object.entries(currentQuestion.options || {})
                .map(([k, v]) => `${k}. ${v}`)
                .join('. ');
        if (payload.trim()) {
          audioEngine.unlockAndResume().catch(() => {});
          audioEngine.speakText(payload).catch(() => {});
        }
        break;
      }
      case 'speak_explanation':
        if (currentQuestion.explanation && (!isExamMode && Boolean(practiceSelectedOption))) {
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

  // Keyboard Navigation + Long-press 1,2,3,4 (~0.4s) to read answer option aloud
  useEffect(() => {
    const NUM_TO_OPT: Record<string, string> = {
      '1': 'A',
      '2': 'B',
      '3': 'C',
      '4': 'D',
    };
    const LETTER_TO_OPT: Record<string, string> = {
      a: 'A',
      A: 'A',
      b: 'B',
      B: 'B',
      c: 'C',
      C: 'C',
      d: 'D',
      D: 'D',
    };

    const clearKeyTimer = (keyName: string) => {
      const t = heldKeyTimersRef.current[keyName];
      if (t) {
        clearTimeout(t);
        heldKeyTimersRef.current[keyName] = null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPdfModalOpen) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (!currentQuestion) return;

      // Exam mode left/right arrow navigation
      if (isExamMode && !examSubmitted) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          jumpToExamQuestion(currentExamIndex - 1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          jumpToExamQuestion(currentExamIndex + 1);
          return;
        }
      }

      // Hold Space (~0.4s) to read answer (correct answer if revealed, or all options otherwise)
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (e.repeat) return;

        heldKeyTriggeredRef.current.space = false;
        clearKeyTimer('space');

        const correctKey = currentQuestion.correct_answer?.trim().toUpperCase() || '';
        const correctOptText = currentQuestion.options?.[correctKey];
        const isAnswerRevealed = !isExamMode && Boolean(practiceSelectedOption);

        const speakPayload =
          isAnswerRevealed && correctOptText
            ? `Đáp án đúng: ${correctKey}. ${correctOptText}`
            : Object.entries(currentQuestion.options || {})
                .map(([k, v]) => `${k}. ${v}`)
                .join('. ');

        if (speakPayload.trim()) {
          if (isAnswerRevealed && correctKey) {
            setKeyboardHeldOption(correctKey);
          }
          heldKeyTimersRef.current.space = setTimeout(() => {
            heldKeyTriggeredRef.current.space = true;
            setKeyboardHeldOption(null);
            audioEngine.unlockAndResume().catch(() => {});
            audioEngine.speakText(speakPayload).catch(() => {});
          }, 400);
        }
        return;
      }

      // Hold 0 (~0.4s) to read explanation when visible
      if (e.key === '0') {
        if (e.repeat) return;
        if (isExamMode || !practiceSelectedOption || !currentQuestion.explanation) return;

        heldKeyTriggeredRef.current['0'] = false;
        clearKeyTimer('0');
        setKeyboardHoldingExplanation(true);

        heldKeyTimersRef.current['0'] = setTimeout(() => {
          heldKeyTriggeredRef.current['0'] = true;
          setKeyboardHoldingExplanation(false);
          audioEngine.unlockAndResume().catch(() => {});
          audioEngine.speakText(`Giải thích: ${currentQuestion.explanation}`).catch(() => {});
        }, 400);
        return;
      }

      if (e.key in NUM_TO_OPT) {
        if (e.repeat) return;
        const numKey = e.key;
        const optKey = NUM_TO_OPT[numKey];
        const optText = currentQuestion.options?.[optKey];

        heldKeyTriggeredRef.current[numKey] = false;
        clearKeyTimer(numKey);

        if (optText) {
          setKeyboardHeldOption(optKey);
          heldKeyTimersRef.current[numKey] = setTimeout(() => {
            heldKeyTriggeredRef.current[numKey] = true;
            setKeyboardHeldOption(null);
            audioEngine.unlockAndResume().catch(() => {});
            audioEngine.speakText(`${optKey}. ${optText}`).catch(() => {});
          }, 400);
        }
        return;
      }

      if (e.key in LETTER_TO_OPT && (isExamMode || !practiceSelectedOption)) {
        const optKey = LETTER_TO_OPT[e.key];
        if (currentQuestion.options?.[optKey]) {
          handleSelectOption(optKey);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        clearKeyTimer('space');
        heldKeyTriggeredRef.current.space = false;
        setKeyboardHeldOption(null);
        return;
      }

      if (e.key === '0') {
        clearKeyTimer('0');
        heldKeyTriggeredRef.current['0'] = false;
        setKeyboardHoldingExplanation(false);
        return;
      }

      if (!(e.key in NUM_TO_OPT)) return;
      const numKey = e.key;
      const optKey = NUM_TO_OPT[numKey];
      clearKeyTimer(numKey);
      setKeyboardHeldOption((prev) => (prev === optKey ? null : prev));

      if (heldKeyTriggeredRef.current[numKey]) {
        heldKeyTriggeredRef.current[numKey] = false;
        return;
      }

      if (isPdfModalOpen || !currentQuestion) return;

      if (isExamMode) {
        if (currentQuestion.options?.[optKey]) {
          handleSelectOption(optKey);
        }
      } else if (!practiceSelectedOption) {
        if (currentQuestion.options?.[optKey]) {
          handleSelectOption(optKey);
        }
      } else if (isCorrect !== null) {
        if (numKey === '1') handleRateSrs(1);
        if (numKey === '2') handleRateSrs(2);
        if (numKey === '3' && isCorrect) handleRateSrs(3);
        if (numKey === '4' && isCorrect) handleRateSrs(4);
      }
    };

    const handleWindowBlur = () => {
      Object.keys(heldKeyTimersRef.current).forEach(clearKeyTimer);
      setKeyboardHeldOption(null);
      setKeyboardHoldingExplanation(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    currentQuestion,
    practiceSelectedOption,
    isCorrect,
    isExamMode,
    examSubmitted,
    isPdfModalOpen,
    currentExamIndex,
    examQuestions.length,
    srsRecords,
    scheduleConfig,
  ]);

  const questionHold = useLongPressSpeak({
    text: mainQuestion,
    disabled: !currentQuestion,
  });

  const explanationHold = useLongPressSpeak({
    text: currentQuestion?.explanation || '',
    disabled: !currentQuestion?.explanation,
  });

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (totalQuestions === 0) {
    return (
      <div className="max-w-2xl mx-auto mt-6 sm:mt-8 w-full px-1 sm:px-4">
        <button
          onClick={onBack}
          className="mb-6 inline-flex items-center text-primary font-bold uppercase tracking-wider text-base group cursor-pointer min-h-[44px]"
        >
          <ArrowLeft strokeWidth={3} className="w-6 h-6 mr-2 group-hover:-translate-x-1 transition-transform" />
          Quay lại
        </button>
        <div className="card-bauhaus bg-white w-full p-8 sm:p-10 shadow-[6px_6px_0px_0px_#141D26] flex flex-col items-center justify-center text-center">
          <p className="text-ink font-black uppercase text-xl tracking-tight">
            Chưa có câu hỏi trong mục này
          </p>
          <p className="text-sm text-slate mt-2">
            Vui lòng chọn nhóm câu hỏi khác hoặc thêm dữ liệu câu hỏi cho chương.
          </p>
        </div>
      </div>
    );
  }

  if ((isExamMode && examSubmitted) || (!isExamMode && !currentQuestion && queue.length === 0)) {
    const reviewSource = isExamMode ? examQuestions : chapter.questions;
    const correctScore = Object.keys(examAnswers).reduce((acc, uid) => {
      const q = reviewSource.find((item) => item.uid === uid);
      if (q && examAnswers[uid]?.toUpperCase() === q.correct_answer?.trim().toUpperCase()) {
        return acc + 1;
      }
      return acc;
    }, 0);

    const slowQuestions =
      reviewSource
        ?.map((q) => ({ ...q, time: questionTimeSpent[q.uid] || 0 }))
        .filter((q) => q.time > 0)
        .sort((a, b) => b.time - a.time)
        .slice(0, 5) || [];

    return (
      <div className="max-w-2xl mx-auto mt-4 sm:mt-8 w-full px-1 sm:px-4">
        <div className="card-bauhaus bg-white p-6 sm:p-10 text-center relative mb-8">
          <div className="w-16 h-16 bg-semantic-success text-white border-4 border-ink shadow-[4px_4px_0px_0px_#141D26] flex items-center justify-center mx-auto mb-6">
            <Check strokeWidth={4} className="w-9 h-9" />
          </div>
          <h2 className="heading-bauhaus text-3xl sm:text-4xl mb-4">HOÀN THÀNH!</h2>

          {isExamMode && (
            <div className="mb-8 p-5 sm:p-6 border-4 border-ink bg-surface-soft shadow-[6px_6px_0px_0px_#141D26]">
              <p className="font-black text-4xl sm:text-5xl text-primary mb-2 tabular-nums">
                {totalQuestions > 0 ? ((correctScore / totalQuestions) * 10).toFixed(2) : '0.00'}{' '}
                <span className="text-2xl text-ink">/ 10</span>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-sm font-bold mt-4 tabular-nums">
                <span className="bg-semantic-success/15 text-semantic-success border-2 border-semantic-success px-3 py-1">
                  ĐÚNG: {correctScore}
                </span>
                <span className="bg-semantic-error/15 text-semantic-error border-2 border-semantic-error px-3 py-1">
                  SAI: {Object.keys(examAnswers).length - correctScore}
                </span>
                <span className="bg-white text-ink border-2 border-ink px-3 py-1">
                  BỎ TRỐNG: {totalQuestions - Object.keys(examAnswers).length}
                </span>
              </div>
            </div>
          )}

          {!isExamMode && (
            <p className="font-bold uppercase tracking-wider text-sm sm:text-base mb-8 text-slate">
              Bạn đã hoàn thành tất cả câu hỏi trong phiên ôn tập này.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 font-bold uppercase tracking-wider text-sm sm:text-base text-ink bg-canvas p-4 sm:p-6 border-4 border-ink shadow-[4px_4px_0px_0px_#141D26] mb-8 tabular-nums">
            <div className="flex flex-col items-center">
              <span className="text-slate text-xs mb-1 flex items-center gap-1">
                <Clock className="w-4 h-4" /> THỜI GIAN
              </span>
              <span className="font-black text-lg sm:text-xl">{formatTime(timeSpent)}</span>
            </div>
            <div className="w-0.5 h-10 bg-ink/20 hidden sm:block"></div>
            <div className="flex flex-col items-center">
              <span className="text-slate text-xs mb-1">TB / CÂU</span>
              <span className="font-black text-lg sm:text-xl">
                {totalQuestions > 0 ? (timeSpent / totalQuestions).toFixed(1) : 0}s
              </span>
            </div>
            {!isExamMode && (
              <>
                <div className="w-0.5 h-10 bg-ink/20 hidden sm:block"></div>
                <div className="flex flex-col items-center">
                  <span className="text-slate text-xs mb-1 whitespace-nowrap">CHUỖI ĐÚNG</span>
                  <span className="font-black text-lg sm:text-xl text-primary">{maxStreak}</span>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <button
              onClick={onBack}
              className="btn-secondary w-full sm:w-auto px-8 py-4 text-base cursor-pointer"
            >
              VỀ DANH SÁCH
            </button>
            <button
              onClick={() => {
                const initialList = chapter.questions.map(shuffleQuestionOptions);
                if (isExamMode) {
                  setExamQuestions(initialList);
                  setCurrentExamIndex(0);
                  setExamSubmitted(false);
                  setConfirmSubmitPending(false);
                } else {
                  setQueue(initialList);
                  setPracticeCurrentQuestion(initialList[0]);
                }
                setInitialTotal(initialList.length);
                setCompletedCount(0);
                setPracticeSelectedOption(null);
                setIsCorrect(null);
                setExamAnswers({});
                setExamWrongQuestions([]);
                setTimeLeft(chapter.timeLimit || null);
                setStartTime(Date.now());
                setTimeSpent(0);
                setQuestionTimeSpent({});
                setStreak(0);
                setMaxStreak(0);
              }}
              className="btn-primary w-full sm:w-auto px-8 py-4 text-base flex items-center justify-center gap-3 cursor-pointer"
            >
              <RotateCcw strokeWidth={3} className="w-5 h-5" />
              LÀM LẠI TỪ ĐẦU
            </button>
          </div>
        </div>

        {(isExamMode ? examQuestions : examWrongQuestions)?.length > 0 && (
          <div className="mb-14 mt-10">
            <h3 className="heading-bauhaus text-xl sm:text-2xl mb-6 border-b-4 border-ink pb-2">
              {isExamMode ? 'CHI TIẾT BÀI LÀM' : `CÂU TRẢ LỜI SAI (${examWrongQuestions.length})`}
            </h3>
            <div className="space-y-6">
              {(isExamMode ? examQuestions : examWrongQuestions).map((q, idx) => (
                <div
                  key={q.uid}
                  className="card-bauhaus p-5 sm:p-6 bg-white border-2 sm:border-4 border-ink shadow-[6px_6px_0px_0px_#141D26] rounded-none"
                >
                  <p className="font-bold text-base sm:text-lg mb-5 leading-relaxed">
                    <span className="bg-primary text-white border-2 border-ink px-2 py-1 mr-3 text-sm align-middle tabular-nums">
                      {isExamMode ? `Câu ${idx + 1}` : `Q${q.id}`}
                    </span>
                    <ContentRenderer
                      content={q.content.split(/(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i)[0]}
                      className="inline"
                    />
                  </p>

                  <div className="space-y-4 mt-4 p-3.5 sm:p-4 border-2 border-ink bg-surface-soft">
                    <div className="flex flex-col gap-2 mb-2">
                      {Object.entries(q.options).map(([key, text]) => {
                        const isSelectedOpt = examAnswers[q.uid] === key;
                        const isCorrectOpt = q.correct_answer === key;

                        let optionClass =
                          'flex items-start gap-3 p-3 border-2 border-transparent text-sm sm:text-base ';
                        if (isCorrectOpt) optionClass += 'bg-semantic-success/10 border-semantic-success ';
                        else if (isSelectedOpt && !isCorrectOpt)
                          optionClass += 'bg-semantic-error/10 border-semantic-error line-through ';
                        else optionClass += 'bg-white border-ink/20 opacity-75 ';

                        return (
                          <div key={key} className={optionClass}>
                            <span className="font-bold shrink-0 w-6">{key}.</span>
                            <span className="flex-1">{String(text)}</span>
                            {isCorrectOpt && (
                              <Check className="w-5 h-5 text-semantic-success inline shrink-0" strokeWidth={3} />
                            )}
                            {isSelectedOpt && !isCorrectOpt && (
                              <X className="w-5 h-5 text-semantic-error inline shrink-0" strokeWidth={3} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {q.explanation && (
                      <div className="mt-4 bg-white p-4 border-2 sm:border-4 border-ink text-[15px] sm:text-base font-medium">
                        <p className="font-black uppercase tracking-wider mb-2 text-sm">GIẢI THÍCH:</p>
                        <ContentRenderer content={q.explanation} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {slowQuestions.length > 0 && (
          <div className="mb-14 mt-8">
            <h3 className="heading-bauhaus text-xl sm:text-2xl mb-6 border-b-4 border-ink pb-2">
              CÁC CÂU TỐN NHIỀU THỜI GIAN NHẤT
            </h3>
            <div className="space-y-6">
              {slowQuestions.map((q) => (
                <div
                  key={q.uid}
                  className="card-bauhaus p-5 sm:p-6 bg-white border-2 sm:border-4 border-ink shadow-[6px_6px_0px_0px_#141D26] rounded-none"
                >
                  <div className="flex justify-between items-start mb-4 gap-4">
                    <p className="font-bold text-base sm:text-lg leading-relaxed pt-1">
                      <span className="bg-primary-yellow text-ink border-2 border-ink px-2 py-1 mr-3 text-sm align-middle shadow-[2px_2px_0px_0px_#141D26] tabular-nums">
                        Q{q.id}
                      </span>
                      <ContentRenderer
                        content={q.content.split(/(?=Cách hỏi\s*\d*:|cách hỏi\s*\d*:)/i)[0]}
                        className="inline"
                      />
                    </p>
                    <div className="shrink-0 font-display font-bold text-lg sm:text-xl bg-surface-soft border-2 border-ink px-3 py-2 text-primary shadow-[2px_2px_0px_0px_#141D26] tabular-nums">
                      {formatTime(q.time)}
                    </div>
                  </div>

                  <div className="p-4 border-2 border-ink bg-surface-soft">
                    <p className="font-bold text-base sm:text-lg">
                      <span className="text-semantic-success mr-3 inline-flex items-center">
                        <Check className="w-5 h-5 mr-1 inline" strokeWidth={3} />
                        ĐÁP ÁN:
                      </span>
                      <ContentRenderer content={q.correct_answer} className="inline" />
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!currentQuestion) return null;

  const prevRecord = srsRecords[currentQuestion.uid];
  const m1 = computeNextIntervalMinutes(prevRecord, 1, Boolean(isCorrect), scheduleConfig);
  const m2 = computeNextIntervalMinutes(prevRecord, 2, Boolean(isCorrect), scheduleConfig);
  const m3 = computeNextIntervalMinutes(prevRecord, 3, true, scheduleConfig);
  const m4 = computeNextIntervalMinutes(prevRecord, 4, true, scheduleConfig);
  const lockHighLevels = isCorrect === false;

  const currentDisplayIndex = isExamMode
    ? currentExamIndex + 1
    : Math.min(completedCount + 1, Math.max(totalQuestions, 1));

  const examAnsweredCount = isExamMode ? Object.keys(examAnswers).length : 0;
  const examRemainingCount = isExamMode ? Math.max(0, examQuestions.length - examAnsweredCount) : 0;

  return (
    <div
      ref={containerRef}
      className={`mx-auto w-full px-0.5 sm:px-0 pb-10 ${isExamMode ? 'max-w-5xl' : 'max-w-3xl'}`}
    >
      <div
        className={
          isExamMode
            ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start'
            : 'flex flex-col w-full'
        }
      >
        <div className="w-full flex flex-col min-w-0">
          <AudioControlsBar
            onBack={() => {
              audioEngine.stopSpeaking();
              onBack();
            }}
            isSpeaking={audioState.isSpeaking}
            autoplayBlocked={audioState.autoplayBlocked}
            onSpeakQuestion={handleManualSpeakQuestion}
            onStopSpeaking={() => audioEngine.stopSpeaking()}
            prefs={audioState.prefs}
            onUpdatePrefs={handleUpdateAudioPrefs}
            currentIndex={currentDisplayIndex}
            totalCount={totalQuestions}
            timeLeft={isExamMode ? timeLeft : null}
            showSfxToggle={true}
          />

          <div className="card-bauhaus bg-white p-4 sm:p-8 lg:p-10 mb-6 relative">
            {/* Question Meta Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b-2 border-ink/10 text-xs font-bold uppercase tracking-wide text-slate tabular-nums">
              <div className="flex items-center gap-2">
                <span className="bg-surface-soft border-2 border-ink px-2 py-0.5 text-ink font-black">
                  {isExamMode ? `Câu ${currentExamIndex + 1}` : `Q${currentQuestion.id}`} · {currentQuestionTimer}s
                </span>
                {currentQuestion.chapterId && (
                  <span>Chương {currentQuestion.chapterId}</span>
                )}
                {!isExamMode && prevRecord && (
                  <span>· Mức {prevRecord.level}</span>
                )}
              </div>
              <span>Giữ 1–4, Space (đáp án), 0 (giải thích) hoặc chạm giữ ~0.4s để nghe đọc</span>
            </div>

            {/* Question Text (Long-press readable) */}
            <div
              {...questionHold.bind}
              className={`mb-5 sm:mb-6 relative z-10 select-none touch-manipulation p-1 -m-1 transition-colors ${
                questionHold.isHolding ? 'bg-primary-yellow/25' : ''
              }`}
            >
              <h1 className="font-bold text-base sm:text-[17px] leading-relaxed text-ink">
                <ContentRenderer content={mainQuestion} className="inline" />
                {otherWays && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowOtherWays(!showOtherWays);
                    }}
                    className="inline-flex items-center justify-center ml-2 text-primary hover:text-ink transition-colors align-middle cursor-pointer"
                    title="Xem các cách hỏi khác"
                  >
                    <HelpCircle strokeWidth={2.5} className="w-6 h-6" />
                  </button>
                )}
              </h1>

              {currentQuestion.image && (
                <div className="mt-4 border-2 border-ink bg-canvas p-3">
                  <img
                    src={currentQuestion.image}
                    alt={`Hình minh họa câu ${currentQuestion.id}`}
                    referrerPolicy="no-referrer"
                    className="max-h-80 w-auto mx-auto object-contain"
                  />
                </div>
              )}

              {showOtherWays && otherWays && (
                <div className="mt-4 bg-surface-soft border-2 border-ink p-4 text-left font-sans text-sm sm:text-[15px] text-ink rounded-none">
                  <p className="font-bold mb-2">Các cách hỏi khác:</p>
                  <ul className="space-y-2 list-disc list-inside marker:text-primary">
                    {otherWays.map((way, idx) => (
                      <li key={idx} className="leading-snug font-medium">
                        <ContentRenderer content={way} className="inline" />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Answer Options (each supports 400ms pointer/keyboard hold reading) */}
            <div className="space-y-3 sm:space-y-3.5">
              {Object.entries(currentQuestion.options).map(([key, text]) => (
                <OptionButton
                  key={key}
                  optionKey={key}
                  text={String(text)}
                  selectedOption={selectedOption}
                  correctAnswer={currentQuestion.correct_answer}
                  isCorrect={isCorrect}
                  isExamMode={isExamMode}
                  isKeyboardHolding={keyboardHeldOption === key}
                  onSelect={handleSelectOption}
                />
              ))}
            </div>

            {/* Exam Mode Prev / Next Navigation */}
            {isExamMode && (
              <div className="mt-6 pt-5 border-t-2 border-ink/15 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentExamIndex <= 0}
                  onClick={() => jumpToExamQuestion(currentExamIndex - 1)}
                  className="border-2 border-ink bg-white px-4 min-h-[44px] flex items-center gap-1.5 text-xs sm:text-sm font-black uppercase tracking-wider text-ink hover:bg-surface-soft disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" strokeWidth={3} />
                  Câu trước
                </button>
                <button
                  type="button"
                  disabled={currentExamIndex >= examQuestions.length - 1}
                  onClick={() => jumpToExamQuestion(currentExamIndex + 1)}
                  className="border-2 border-ink bg-white px-4 min-h-[44px] flex items-center gap-1.5 text-xs sm:text-sm font-black uppercase tracking-wider text-ink hover:bg-surface-soft disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Câu tiếp
                  <ArrowRight className="w-4 h-4" strokeWidth={3} />
                </button>
              </div>
            )}

            {/* Explanation (Long-press readable) */}
            {!isExamMode && selectedOption && currentQuestion.explanation && (
              <div
                {...explanationHold.bind}
                className={`mt-6 sm:mt-8 pt-5 sm:pt-6 border-t-2 border-ink/15 select-none touch-manipulation transition-colors ${
                  explanationHold.isHolding || keyboardHoldingExplanation ? 'bg-primary-yellow/20' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <p className="font-black uppercase tracking-tight text-sm px-2.5 py-1 bg-surface-soft border-2 border-ink">
                    GIẢI THÍCH
                  </p>
                  {(currentQuestion.difficulty || currentQuestion.bloom_level) && (
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate">
                      {currentQuestion.difficulty && <span>Độ khó: {currentQuestion.difficulty}</span>}
                      {currentQuestion.difficulty && currentQuestion.bloom_level && <span aria-hidden="true">·</span>}
                      {currentQuestion.bloom_level && <span>{currentQuestion.bloom_level}</span>}
                    </div>
                  )}
                </div>
                <div className="font-sans text-sm sm:text-[15px] leading-relaxed font-medium bg-surface-soft border-2 sm:border-[3px] border-ink p-4 sm:p-5 shadow-[4px_4px_0px_0px_#141D26] rounded-none">
                  <ContentRenderer content={currentQuestion.explanation} />

                  {(currentQuestion.subsection || currentQuestion.knowledge_area || currentQuestion.quote) && (
                    <div className="mt-4 pt-4 border-t-2 border-ink/20 text-sm flex flex-col gap-2">
                      {(currentQuestion.subsection || currentQuestion.knowledge_area) && (
                        <div className="flex flex-wrap gap-2 items-center">
                          <span className="font-bold">Chủ đề:</span>
                          <span>{currentQuestion.subsection || currentQuestion.knowledge_area}</span>
                        </div>
                      )}
                      {currentQuestion.quote && (
                        <div className="text-ink/80 italic">
                          <span className="font-bold not-italic">Trích dẫn: </span>
                          “{currentQuestion.quote}”
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 4-Level SRS Rating Bar (Practice Mode after selecting option) */}
            {!isExamMode && selectedOption && (
              <div ref={feedbackRef} className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t-4 border-ink">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="text-xs sm:text-sm font-black uppercase tracking-wide text-ink">
                    {isCorrect
                      ? 'Chính xác · Chọn mức độ nhớ để sang câu tiếp'
                      : 'Chưa đúng · Đã khóa Mức 3–4, chọn Mức 1 hoặc 2 để tiếp tục'}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleRateSrs(1)}
                    className="min-h-[60px] p-3 border-2 border-ink border-t-4 border-t-semantic-error bg-white hover:bg-semantic-error hover:text-white transition-colors text-left flex flex-col justify-between cursor-pointer"
                  >
                    <span className="text-xs font-black uppercase">1. Rất khó</span>
                    <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">
                      {formatMinutesLabel(m1)} · Lặp lại
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRateSrs(2)}
                    className="min-h-[60px] p-3 border-2 border-ink border-t-4 border-t-primary-yellow bg-white hover:bg-primary-yellow hover:text-ink transition-colors text-left flex flex-col justify-between cursor-pointer"
                  >
                    <span className="text-xs font-black uppercase">2. Khó</span>
                    <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">
                      {formatMinutesLabel(m2)}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={lockHighLevels}
                    onClick={() => handleRateSrs(3)}
                    className={`min-h-[60px] p-3 border-2 border-ink text-left flex flex-col justify-between transition-colors ${
                      lockHighLevels
                        ? 'bg-surface-soft text-ink/45 cursor-not-allowed'
                        : 'border-t-4 border-t-primary bg-white hover:bg-primary hover:text-white cursor-pointer'
                    }`}
                  >
                    <span className="text-xs font-black uppercase flex items-center justify-between gap-1">
                      <span>3. Khá nhớ</span>
                      {lockHighLevels && <Lock className="w-3.5 h-3.5 shrink-0" />}
                    </span>
                    <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">
                      {lockHighLevels ? 'Khóa khi sai' : formatMinutesLabel(m3)}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={lockHighLevels}
                    onClick={() => handleRateSrs(4)}
                    className={`min-h-[60px] p-3 border-2 border-ink text-left flex flex-col justify-between transition-colors ${
                      lockHighLevels
                        ? 'bg-surface-soft text-ink/45 cursor-not-allowed'
                        : 'border-t-4 border-t-semantic-success bg-white hover:bg-semantic-success hover:text-white cursor-pointer'
                    }`}
                  >
                    <span className="text-xs font-black uppercase flex items-center justify-between gap-1">
                      <span>4. Đã thuộc</span>
                      {lockHighLevels && <Lock className="w-3.5 h-3.5 shrink-0" />}
                    </span>
                    <span className="text-xs sm:text-sm font-bold tabular-nums mt-1">
                      {lockHighLevels ? 'Khóa khi sai' : formatMinutesLabel(m4)}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {!isExamMode &&
              currentQuestion.chapterId &&
              currentQuestion.chapterId > 0 &&
              currentQuestion.chapterId < 100 && (
                <div className="mt-6 pt-5 border-t-2 border-ink/15 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate">
                    Xem tài liệu giáo trình chương {currentQuestion.chapterId}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentPdfUrl(`/slide/c${currentQuestion.chapterId}.pdf`);
                      setIsPdfModalOpen(true);
                    }}
                    className="btn-secondary px-4 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer"
                  >
                    <Presentation strokeWidth={2.5} className="w-4 h-4" />
                    Xem Giáo Trình
                  </button>
                </div>
              )}
          </div>
        </div>

        {/* Exam Mode Question Navigator Palette */}
        {isExamMode && (
          <aside className="bg-white border-2 sm:border-[3px] border-ink p-4 sm:p-5 shadow-[5px_5px_0px_#141D26] lg:sticky lg:top-2 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-ink">
              <h3 className="heading-bauhaus text-base text-ink">BẢNG CÂU HỎI</h3>
              <span className="bg-surface-soft border-2 border-ink px-2 py-0.5 text-xs font-black tabular-nums text-ink">
                {examAnsweredCount}/{examQuestions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2 max-h-[300px] lg:max-h-[380px] overflow-y-auto pr-0.5">
              {examQuestions.map((q, idx) => {
                const isCurrent = idx === currentExamIndex;
                const isAnswered = Boolean(examAnswers[q.uid]);

                let cellStyle =
                  'bg-white text-ink border-ink/35 hover:border-ink font-bold';
                if (isCurrent) {
                  cellStyle =
                    'bg-primary text-white border-ink shadow-[2px_2px_0px_#141D26] font-black';
                } else if (isAnswered) {
                  cellStyle =
                    'bg-semantic-success/20 text-ink border-semantic-success font-black hover:bg-semantic-success/30';
                }

                return (
                  <button
                    key={q.uid}
                    type="button"
                    onClick={() => jumpToExamQuestion(idx)}
                    className={`min-h-[40px] border-2 text-xs sm:text-sm tabular-nums transition-colors cursor-pointer ${cellStyle}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate pt-1 border-t-2 border-ink/10">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-primary border border-ink inline-block" />
                Đang xem
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-semantic-success/25 border border-semantic-success inline-block" />
                Đã chọn
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-white border border-ink/40 inline-block" />
                Chưa làm
              </span>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (examRemainingCount > 0 && !confirmSubmitPending) {
                    setConfirmSubmitPending(true);
                    return;
                  }
                  finishExam();
                }}
                className={`w-full py-3.5 text-sm font-black uppercase tracking-wider border-2 border-ink shadow-[4px_4px_0px_#141D26] transition-all cursor-pointer ${
                  confirmSubmitPending
                    ? 'bg-semantic-error text-white'
                    : 'bg-ink text-white hover:bg-charcoal'
                }`}
              >
                {confirmSubmitPending
                  ? `Còn ${examRemainingCount} câu · Bấm lại để nộp`
                  : 'NỘP BÀI THI'}
              </button>
              {confirmSubmitPending && (
                <button
                  type="button"
                  onClick={() => setConfirmSubmitPending(false)}
                  className="w-full py-2 border-2 border-ink bg-white text-xs font-bold uppercase text-ink hover:bg-surface-soft cursor-pointer"
                >
                  Tiếp tục làm bài
                </button>
              )}
            </div>
          </aside>
        )}

        <PdfViewerModal
          isOpen={isPdfModalOpen}
          onClose={() => setIsPdfModalOpen(false)}
          fileUrl={currentPdfUrl}
          title={
            currentQuestion?.chapterId
              ? `Giáo trình Chương ${currentQuestion.chapterId}`
              : 'Giáo trình'
          }
        />
      </div>
    </div>
  );
}
