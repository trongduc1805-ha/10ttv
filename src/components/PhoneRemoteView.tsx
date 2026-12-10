import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FlipVertical,
  Lock,
  Smartphone,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { SrsLevel } from '../types';
import { audioEngine } from '../utils/audioEngine';
import {
  RemoteCommand,
  RemotePresence,
  RemoteSocketClient,
  RemoteStatePayload,
} from '../utils/remoteBridge';

type AudioTarget = 'pc' | 'phone' | 'both';

interface PhoneRemoteViewProps {
  roomId: string;
  onExitRemote: () => void;
}

export default function PhoneRemoteView({ roomId, onExitRemote }: PhoneRemoteViewProps) {
  const [remoteState, setRemoteState] = useState<RemoteStatePayload | null>(null);
  const [presence, setPresence] = useState<RemotePresence>({
    roomId,
    hostCount: 0,
    remoteCount: 0,
    connected: false,
  });
  const [audioTarget, setAudioTarget] = useState<AudioTarget>('pc');
  const [showFullOptions, setShowFullOptions] = useState<boolean>(true);
  const [holdingOption, setHoldingOption] = useState<string | null>(null);

  const clientRef = useRef<RemoteSocketClient | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    const client = new RemoteSocketClient({
      roomId,
      role: 'remote',
      onPresence: setPresence,
      onStateSync: (nextState) => {
        setRemoteState(nextState);
      },
    });
    clientRef.current = client;
    client.connect();

    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      audioEngine.stopSpeaking();
      client.destroy();
      clientRef.current = null;
    };
  }, [roomId]);

  const sendCmd = (command: RemoteCommand) => {
    clientRef.current?.sendCommand(command);
  };

  const speakLocallyIfNeeded = (text: string) => {
    if (audioTarget === 'phone' || audioTarget === 'both') {
      audioEngine.unlockSync();
      audioEngine.speakText(text).catch(() => {});
    }
  };

  const handleAudioAction = (
    kind: 'speak_question' | 'speak_answer' | 'speak_explanation' | 'stop_speak'
  ) => {
    if (kind === 'stop_speak') {
      audioEngine.stopSpeaking();
      if (audioTarget === 'pc' || audioTarget === 'both') {
        sendCmd({ action: 'stop_speak' });
      }
      return;
    }

    if (audioTarget === 'pc' || audioTarget === 'both') {
      sendCmd({ action: kind });
    }

    if (!remoteState) return;
    if (kind === 'speak_question') {
      speakLocallyIfNeeded(remoteState.questionText);
    } else if (kind === 'speak_answer') {
      const cKey = remoteState.correctAnswer?.trim().toUpperCase() || '';
      const cText = cKey ? remoteState.options?.[cKey] : '';
      const revealed =
        remoteState.mode === 'flashcard' ||
        (remoteState.mode === 'quiz' && Boolean(remoteState.selectedOption));
      if (revealed && cKey && cText) {
        speakLocallyIfNeeded(`Đáp án đúng: ${cKey}. ${cText}`);
      } else {
        const allOpts = Object.entries(remoteState.options || {})
          .map(([k, v]) => `${k}. ${v}`)
          .join('. ');
        if (allOpts) speakLocallyIfNeeded(allOpts);
      }
    } else if (kind === 'speak_explanation' && remoteState.explanation) {
      speakLocallyIfNeeded(`Giải thích: ${remoteState.explanation}`);
    }
  };

  const optionKeys = useMemo(() => {
    if (!remoteState?.options) return ['A', 'B', 'C', 'D'];
    const keys = Object.keys(remoteState.options);
    return keys.length > 0 ? keys : ['A', 'B', 'C', 'D'];
  }, [remoteState?.options]);

  const handleOptionPointerDown = (key: string) => {
    holdTriggeredRef.current = false;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    setHoldingOption(key);
    holdTimerRef.current = setTimeout(() => {
      holdTriggeredRef.current = true;
      setHoldingOption(null);
      const optText = remoteState?.options?.[key] || '';
      if (audioTarget === 'pc' || audioTarget === 'both') {
        sendCmd({ action: 'speak_option', optionKey: key });
      }
      if (optText) {
        speakLocallyIfNeeded(`${key}. ${optText}`);
      }
    }, 400);
  };

  const handleOptionPointerUpOrCancel = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldingOption(null);
  };

  const handleSelectOption = (key: string) => {
    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false;
      return;
    }
    if (navigator.vibrate) {
      try {
        navigator.vibrate(25);
      } catch {
        // Ignore unsupported vibrate
      }
    }
    audioEngine.unlockSync();
    sendCmd({ action: 'select_option', optionKey: key });
  };

  const handleRateSrs = (level: SrsLevel) => {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(25);
      } catch {
        // Ignore
      }
    }
    audioEngine.unlockSync();
    sendCmd({ action: 'rate_srs', level });
  };

  const isHostOnline = presence.connected && presence.hostCount > 0;
  const isQuiz = remoteState?.mode === 'quiz';
  const isExam = remoteState?.mode === 'exam';
  const isFlashcard = remoteState?.mode === 'flashcard';
  const hasQuizAnswer = isQuiz && Boolean(remoteState?.selectedOption);
  const canExplain =
    Boolean(remoteState?.explanation) &&
    (hasQuizAnswer || (isFlashcard && Boolean(remoteState?.isFlipped)));

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-between pb-[env(safe-area-inset-bottom,16px)]">
      {/* Top Remote Status Bar */}
      <header className="bg-ink text-white border-b-4 border-ink px-3.5 py-3 flex items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 bg-primary border-2 border-white flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-white" strokeWidth={2.5} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-black text-xs uppercase tracking-wider">
                REMOTE · {roomId}
              </span>
              {isHostOnline ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-semantic-success">
                  <Wifi className="w-3.5 h-3.5" strokeWidth={2.5} />
                  Máy tính sẵn sàng
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary-yellow">
                  <WifiOff className="w-3.5 h-3.5" strokeWidth={2.5} />
                  {presence.connected ? 'Chờ máy tính...' : 'Đang kết nối...'}
                </span>
              )}
            </div>
            {remoteState && remoteState.mode !== 'idle' && (
              <p className="text-[11px] text-white/75 truncate">{remoteState.sessionTitle}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onExitRemote}
          className="border-2 border-white bg-ink hover:bg-white hover:text-ink px-2.5 min-h-[36px] text-[11px] font-black uppercase tracking-wider shrink-0 cursor-pointer"
        >
          Thoát
        </button>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto p-3.5 space-y-3.5 flex flex-col">
        {/* Audio Target Switcher */}
        <div className="bg-white border-2 border-ink p-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wide text-ink">
            Loa phát đọc:
          </span>
          <div className="grid grid-cols-3 border-2 border-ink bg-canvas p-0.5 gap-0.5">
            {(
              [
                { id: 'pc', label: 'Máy tính' },
                { id: 'phone', label: 'Điện thoại' },
                { id: 'both', label: 'Cả hai' },
              ] as Array<{ id: AudioTarget; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  audioEngine.unlockSync();
                  setAudioTarget(opt.id);
                }}
                className={`px-2.5 py-1.5 text-[11px] font-black uppercase cursor-pointer ${
                  audioTarget === opt.id ? 'bg-ink text-white' : 'text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Standby when PC has not started a session */}
        {!remoteState || remoteState.mode === 'idle' ? (
          <div className="flex-1 bg-white border-2 border-ink shadow-[4px_4px_0px_#141D26] p-6 flex flex-col items-center justify-center text-center space-y-3">
            <Smartphone className="w-10 h-10 text-primary" strokeWidth={2.5} />
            <h2 className="heading-bauhaus text-lg text-ink">
              {isHostOnline ? 'ĐÃ KẾT NỐI VỚI MÁY TÍNH' : 'ĐANG CHỜ MÁY TÍNH KẾT NỐI'}
            </h2>
            <p className="text-xs sm:text-sm text-slate max-w-sm leading-relaxed">
              Hãy mở một bài Trắc nghiệm, Flashcard hoặc Đề thi trên máy tính. Bảng nút chọn A/B/C/D, đọc đáp án và chọn mức SRS sẽ tự động xuất hiện tại đây.
            </p>
            <button
              type="button"
              onClick={() => sendCmd({ action: 'request_sync' })}
              className="border-2 border-ink bg-canvas px-4 min-h-[40px] text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              Đồng bộ lại
            </button>
          </div>
        ) : remoteState.isFinished ? (
          <div className="flex-1 bg-white border-2 border-ink shadow-[4px_4px_0px_#141D26] p-6 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-14 h-14 bg-semantic-success text-white border-2 border-ink flex items-center justify-center">
              <Check className="w-8 h-8" strokeWidth={3} />
            </div>
            <h2 className="heading-bauhaus text-xl text-ink">ĐÃ HOÀN THÀNH PHIÊN HỌC</h2>
            <p className="text-xs sm:text-sm text-slate">
              Xem kết quả tổng hợp trên màn hình máy tính hoặc bắt đầu phiên mới.
            </p>
          </div>
        ) : (
          <>
            {/* Question Progress & Preview Card */}
            <div className="bg-white border-2 border-ink p-3.5 shadow-[3px_3px_0px_#141D26] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-black uppercase tracking-wider tabular-nums">
                <span className="bg-surface-soft border border-ink px-2 py-0.5 text-ink">
                  Câu {remoteState.questionIndex + 1}/{remoteState.totalQuestions}
                  {remoteState.questionId ? ` · Q${remoteState.questionId}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setShowFullOptions((v) => !v)}
                  className="text-primary underline cursor-pointer text-[11px] font-bold"
                >
                  {showFullOptions ? 'Thu gọn chữ' : 'Hiện đầy đủ'}
                </button>
              </div>
              {remoteState.subsection && (
                <p className="text-[11px] font-bold text-primary leading-snug">
                  {remoteState.subsection}
                </p>
              )}
              <p
                className={`text-sm font-bold text-ink leading-snug ${
                  showFullOptions ? '' : 'line-clamp-3'
                }`}
              >
                {remoteState.questionText}
              </p>
            </div>

            {/* Audio Reading Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => handleAudioAction('speak_question')}
                className="border-2 border-ink bg-white active:bg-primary active:text-white px-2.5 min-h-[46px] text-xs font-black uppercase flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_#141D26] cursor-pointer"
              >
                <Volume2 className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                Đọc câu hỏi
              </button>
              <button
                type="button"
                onClick={() => handleAudioAction('speak_answer')}
                className="border-2 border-ink bg-primary-yellow/35 active:bg-primary active:text-white px-2.5 min-h-[46px] text-xs font-black uppercase flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_#141D26] cursor-pointer"
              >
                <Volume2 className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                Đọc đáp án
              </button>
              <button
                type="button"
                disabled={!canExplain}
                onClick={() => handleAudioAction('speak_explanation')}
                className="border-2 border-ink bg-white active:bg-primary active:text-white px-2.5 min-h-[46px] text-xs font-black uppercase flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_#141D26] cursor-pointer disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed"
              >
                <Volume2 className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                Giải thích
              </button>
              <button
                type="button"
                onClick={() => handleAudioAction('stop_speak')}
                className="border-2 border-ink bg-surface-soft active:bg-ink active:text-white px-2.5 min-h-[46px] text-xs font-black uppercase flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_#141D26] cursor-pointer"
              >
                <VolumeX className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                Dừng đọc
              </button>
            </div>

            {/* FLASHCARD MODE CONTROLS */}
            {isFlashcard ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => sendCmd({ action: 'flip_card' })}
                  className="w-full min-h-[68px] border-[3px] border-ink bg-primary text-white font-black uppercase tracking-wider text-base flex items-center justify-center gap-2.5 shadow-[4px_4px_0px_#141D26] active:translate-x-[2px] active:translate-y-[2px] cursor-pointer"
                >
                  <FlipVertical className="w-5 h-5" strokeWidth={2.5} />
                  {remoteState.isFlipped ? 'ÚP LẠI MẶT TRƯỚC' : 'LẬT THẺ XEM ĐÁP ÁN'}
                </button>

                {remoteState.isFlipped && (
                  <div className="bg-white border-2 border-ink p-3.5 space-y-2">
                    <p className="text-xs font-black uppercase text-semantic-success">
                      Đáp án đúng: {remoteState.correctAnswer}
                    </p>
                    {remoteState.correctAnswer &&
                      remoteState.options?.[remoteState.correctAnswer] && (
                        <p className="text-sm font-bold text-ink">
                          {remoteState.options[remoteState.correctAnswer]}
                        </p>
                      )}
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-black uppercase tracking-wide text-ink">
                    Chọn mức độ nhớ SRS:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {([1, 2, 3, 4] as SrsLevel[]).map((lvl) => {
                      const labels: Record<SrsLevel, string> = {
                        1: 'Mức 1 · Quên',
                        2: 'Mức 2 · Khó',
                        3: 'Mức 3 · Khá nhớ',
                        4: 'Mức 4 · Đã thuộc',
                      };
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => handleRateSrs(lvl)}
                          className="p-3 border-2 border-ink bg-white active:bg-primary active:text-white text-left shadow-[2px_2px_0px_#141D26] cursor-pointer"
                        >
                          <p className="text-xs font-black uppercase text-ink">{labels[lvl]}</p>
                          {remoteState.srsIntervals?.[lvl] && (
                            <p className="text-[11px] font-bold text-primary mt-0.5 tabular-nums">
                              {remoteState.srsIntervals[lvl]}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* QUIZ / EXAM MODE A/B/C/D PAD */
              <div className="space-y-3">
                <p className="text-[11px] font-bold text-slate uppercase tracking-wide">
                  Chạm để chọn đáp án · Nhấn giữ 0.4s để đọc đáp án đó
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {optionKeys.map((key) => {
                    const text = remoteState.options?.[key] || '';
                    const isSelected = remoteState.selectedOption === key;
                    const cKey = remoteState.correctAnswer?.trim().toUpperCase() || '';
                    const isCorrectOpt = key.toUpperCase() === cKey;

                    let cardCls = 'bg-white border-ink shadow-[3px_3px_0px_#141D26]';
                    let badgeCls = 'bg-canvas text-ink border-ink';

                    if (remoteState.selectedOption) {
                      if (isExam) {
                        if (isSelected) {
                          cardCls = 'bg-primary/15 border-ink shadow-[3px_3px_0px_#141D26]';
                          badgeCls = 'bg-primary text-white border-ink';
                        }
                      } else {
                        if (isSelected && remoteState.isCorrect) {
                          cardCls = 'bg-semantic-success/20 border-ink';
                          badgeCls = 'bg-semantic-success text-white border-ink';
                        } else if (isSelected && !remoteState.isCorrect) {
                          cardCls = 'bg-semantic-error/20 border-ink';
                          badgeCls = 'bg-semantic-error text-white border-ink';
                        } else if (isCorrectOpt) {
                          cardCls = 'bg-semantic-success/10 border-semantic-success border-dashed';
                          badgeCls = 'bg-semantic-success text-white border-semantic-success';
                        } else {
                          cardCls = 'bg-white/60 border-ink/30 opacity-65';
                        }
                      }
                    }

                    if (holdingOption === key) {
                      cardCls += ' ring-2 ring-primary-yellow';
                    }

                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={isQuiz && Boolean(remoteState.selectedOption)}
                        onPointerDown={() => handleOptionPointerDown(key)}
                        onPointerUp={handleOptionPointerUpOrCancel}
                        onPointerLeave={handleOptionPointerUpOrCancel}
                        onPointerCancel={handleOptionPointerUpOrCancel}
                        onClick={() => handleSelectOption(key)}
                        className={`p-3 border-2 text-left flex items-center gap-3 min-h-[68px] select-none touch-manipulation transition-all cursor-pointer disabled:cursor-default ${cardCls}`}
                      >
                        <span
                          className={`w-10 h-10 border-2 flex items-center justify-center font-black text-lg shrink-0 ${badgeCls}`}
                        >
                          {key}
                        </span>
                        {showFullOptions && (
                          <span className="text-xs sm:text-sm font-medium text-ink leading-snug line-clamp-3 flex-1">
                            {text}
                          </span>
                        )}
                        {isQuiz && remoteState.selectedOption && isCorrectOpt && (
                          <Check className="w-5 h-5 text-semantic-success shrink-0 ml-auto" strokeWidth={3} />
                        )}
                        {isQuiz && remoteState.selectedOption && isSelected && !remoteState.isCorrect && (
                          <X className="w-5 h-5 text-semantic-error shrink-0 ml-auto" strokeWidth={3} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Practice SRS Rating Buttons after selecting an answer */}
                {hasQuizAnswer && (
                  <div className="bg-white border-2 border-ink p-3 space-y-2 shadow-[3px_3px_0px_#141D26]">
                    <p className="text-xs font-black uppercase tracking-wide text-ink">
                      {remoteState.isCorrect
                        ? 'Chính xác · Chọn mức độ nhớ để qua câu tiếp:'
                        : 'Chưa đúng · Chọn Mức 1 hoặc Mức 2 để tiếp tục:'}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {([1, 2, 3, 4] as SrsLevel[]).map((lvl) => {
                        const locked = !remoteState.isCorrect && lvl > 2;
                        const labels: Record<SrsLevel, string> = {
                          1: '1 · Rất khó',
                          2: '2 · Khó',
                          3: '3 · Khá nhớ',
                          4: '4 · Đã thuộc',
                        };
                        return (
                          <button
                            key={lvl}
                            type="button"
                            disabled={locked}
                            onClick={() => handleRateSrs(lvl)}
                            className={`p-2.5 border-2 border-ink text-left flex items-center justify-between gap-1.5 transition-all ${
                              locked
                                ? 'bg-surface-soft opacity-45 cursor-not-allowed'
                                : 'bg-canvas active:bg-primary active:text-white shadow-[2px_2px_0px_#141D26] cursor-pointer'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-black uppercase text-ink flex items-center gap-1">
                                {locked && <Lock className="w-3 h-3 shrink-0" />}
                                {labels[lvl]}
                              </p>
                              {remoteState.srsIntervals?.[lvl] && (
                                <p className="text-[11px] font-bold text-primary tabular-nums">
                                  {locked ? 'Đã khóa' : remoteState.srsIntervals[lvl]}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Exam Navigation Bar */}
                {isExam && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={remoteState.questionIndex <= 0}
                      onClick={() => sendCmd({ action: 'prev_question' })}
                      className="border-2 border-ink bg-white min-h-[46px] text-xs font-black uppercase flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <ArrowLeft className="w-4 h-4" strokeWidth={2.5} />
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={remoteState.questionIndex >= remoteState.totalQuestions - 1}
                      onClick={() => sendCmd({ action: 'next_question' })}
                      className="border-2 border-ink bg-white min-h-[46px] text-xs font-black uppercase flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      Sau
                      <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => sendCmd({ action: 'submit_exam' })}
                      className="border-2 border-ink bg-primary text-white min-h-[46px] text-xs font-black uppercase cursor-pointer"
                    >
                      Nộp bài
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
