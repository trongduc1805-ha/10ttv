/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Smartphone } from 'lucide-react';
import ChapterList from './components/ChapterList';
import Quiz from './components/Quiz';
import FlashcardSession from './components/FlashcardSession';
import ExamBuilderModal from './components/ExamBuilderModal';
import ScheduleSettingsModal from './components/ScheduleSettingsModal';
import StudyHub from './components/StudyHub';
import PdfViewerModal from './components/PdfViewerModal';
import RemotePairingModal from './components/RemotePairingModal';
import PhoneRemoteView from './components/PhoneRemoteView';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';
import {
  Chapter,
  Question,
  QuestionFilterGroup,
  QuestionSrsRecord,
  SavedStudySession,
  SrsScheduleConfig,
  StudySessionConfig,
} from './types';
import { loadChapters } from './utils/questionLoader';
import {
  clearSavedSession,
  hydrateQuestionsByUids,
  loadSavedSession,
  loadScheduleConfig,
  loadSrsRecords,
  saveScheduleConfig,
} from './utils/srsStorage';
import {
  getOrCreateHostRoomCode,
  getRemoteCodeFromUrl,
  regenerateHostRoomCode,
  RemoteCommand,
  RemotePresence,
  RemoteSocketClient,
  RemoteStatePayload,
} from './utils/remoteBridge';

export default function App() {
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [selectedScopeChapter, setSelectedScopeChapter] = useState<Chapter | null>(null);
  const [activeSession, setActiveSession] = useState<StudySessionConfig | null>(null);

  const [srsRecords, setSrsRecords] = useState<Record<string, QuestionSrsRecord>>(() =>
    loadSrsRecords()
  );
  const [scheduleConfig, setScheduleConfig] = useState<SrsScheduleConfig>(() =>
    loadScheduleConfig()
  );
  const [savedSession, setSavedSession] = useState<SavedStudySession | null>(() =>
    loadSavedSession()
  );

  const [remoteModeRoomId, setRemoteModeRoomId] = useState<string | null>(() =>
    getRemoteCodeFromUrl()
  );
  const [hostRoomId, setHostRoomId] = useState<string>(() => getOrCreateHostRoomCode());
  const [remotePresence, setRemotePresence] = useState<RemotePresence>({
    roomId: hostRoomId,
    hostCount: 0,
    remoteCount: 0,
    connected: false,
  });
  const [isRemoteModalOpen, setIsRemoteModalOpen] = useState(false);

  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [pdfModalChapter, setPdfModalChapter] = useState<number | null>(null);

  const mainScrollRef = useRef<HTMLDivElement>(null);
  const hostSocketRef = useRef<RemoteSocketClient | null>(null);
  const remoteCommandHandlerRef = useRef<((cmd: RemoteCommand) => void) | null>(null);

  useEffect(() => {
    setChapters(loadChapters());
  }, []);

  useEffect(() => {
    if (remoteModeRoomId) return;
    const client = new RemoteSocketClient({
      roomId: hostRoomId,
      role: 'host',
      onPresence: setRemotePresence,
      onCommand: (cmd) => {
        remoteCommandHandlerRef.current?.(cmd);
      },
    });
    hostSocketRef.current = client;
    client.connect();

    return () => {
      client.destroy();
      hostSocketRef.current = null;
    };
  }, [remoteModeRoomId, hostRoomId]);

  const handleRemoteStateChange = useCallback((state: RemoteStatePayload) => {
    hostSocketRef.current?.sendHostState(state);
  }, []);

  const registerRemoteCommandHandler = useCallback(
    (handler: ((cmd: RemoteCommand) => void) | null) => {
      remoteCommandHandlerRef.current = handler;
    },
    []
  );

  const refreshSavedSession = () => {
    setSavedSession(loadSavedSession());
  };

  const allQuestions = useMemo<Question[]>(
    () => chapters.flatMap((ch) => ch.questions || []),
    [chapters]
  );

  const handleSelectChapterScope = (ch: Chapter | null) => {
    setSelectedScopeChapter(ch);
    setActiveSession(null);
    refreshSavedSession();
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartCustomExam = (examChapter: Chapter) => {
    setIsExamModalOpen(false);
    setActiveSession({
      mode: 'exam',
      title: examChapter.chapter_title || 'Đề thi tùy chỉnh',
      filterKey: 'custom_exam',
      questions: examChapter.questions,
      timeLimit: examChapter.timeLimit,
    });
  };

  const handleStartStudy = (params: {
    mode: 'quiz' | 'flashcard';
    title: string;
    chapterNumber?: number;
    filterKey: QuestionFilterGroup | 'priority';
    questions: Question[];
  }) => {
    setActiveSession({
      mode: params.mode,
      title: params.title,
      chapterNumber: params.chapterNumber,
      filterKey: params.filterKey,
      questions: params.questions,
    });
  };

  const handleResumeSession = () => {
    if (!savedSession) return;
    const restoredQuestions = hydrateQuestionsByUids(chapters, savedSession.queueUids);
    if (restoredQuestions.length === 0) {
      clearSavedSession();
      setSavedSession(null);
      return;
    }

    setActiveSession({
      mode: savedSession.mode,
      title: savedSession.title,
      chapterNumber: savedSession.chapterNumber,
      filterKey: savedSession.filterKey,
      questions: restoredQuestions,
      resumedAnswers: savedSession.answersMap,
      resumedCompletedCount: savedSession.completedCount,
      resumedInitialTotal: savedSession.initialTotal,
    });
  };

  const handleDiscardSession = () => {
    clearSavedSession();
    setSavedSession(null);
  };

  const handleSaveSchedule = (next: SrsScheduleConfig) => {
    setScheduleConfig(next);
    saveScheduleConfig(next);
  };

  const handleBackFromSession = () => {
    setActiveSession(null);
    refreshSavedSession();
  };

  const currentScopeQuestions = selectedScopeChapter
    ? selectedScopeChapter.questions
    : allQuestions;
  const currentScopeTitle = selectedScopeChapter
    ? selectedScopeChapter.chapter_title || `Chương ${selectedScopeChapter.chapter}`
    : 'Toàn bộ môn Thị trường vốn';
  const currentScopeSubtitle = selectedScopeChapter
    ? `Ôn tập riêng Chương ${selectedScopeChapter.chapter}`
    : `Tổng hợp ${chapters.length} chương`;

  useEffect(() => {
    if (remoteModeRoomId || activeSession) return;
    handleRemoteStateChange({
      mode: 'idle',
      sessionTitle: currentScopeTitle,
      questionIndex: 0,
      totalQuestions: currentScopeQuestions.length,
      questionText: '',
      options: {},
      selectedOption: null,
      correctAnswer: null,
      isCorrect: null,
      updatedAt: Date.now(),
    });
  }, [remoteModeRoomId, activeSession, currentScopeTitle, currentScopeQuestions.length, handleRemoteStateChange]);

  const handleExitRemote = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('remote');
    window.history.replaceState({}, '', url.toString());
    setRemoteModeRoomId(null);
  };

  const handleSwitchToRemote = (targetRoomId: string) => {
    setIsRemoteModalOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set('remote', targetRoomId);
    window.history.replaceState({}, '', url.toString());
    setRemoteModeRoomId(targetRoomId);
  };

  const handleRegenerateRemoteCode = () => {
    const nextCode = regenerateHostRoomCode();
    setHostRoomId(nextCode);
    hostSocketRef.current?.updateRoom(nextCode);
  };

  if (remoteModeRoomId) {
    return <PhoneRemoteView roomId={remoteModeRoomId} onExitRemote={handleExitRemote} />;
  }

  const headerTitle = activeSession
    ? activeSession.mode === 'exam'
      ? 'ĐỀ THI TÙY CHỈNH'
      : activeSession.title.toUpperCase()
    : selectedScopeChapter
      ? (selectedScopeChapter.chapter_title || `Chương ${selectedScopeChapter.chapter}`).toUpperCase()
      : 'THỊ TRƯỜNG VỐN';

  const activeSessionChapterObj = useMemo<Chapter | null>(() => {
    if (!activeSession) return null;
    return {
      chapter: activeSession.mode === 'exam' ? 999 : activeSession.chapterNumber || 0,
      chapter_title: activeSession.title,
      timeLimit: activeSession.timeLimit,
      questions: activeSession.questions,
    };
  }, [activeSession]);

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden relative z-0">
      <header className="min-h-[64px] md:h-[72px] bg-white border-b-4 border-ink flex items-center justify-between gap-3 px-3 sm:px-6 md:px-8 shrink-0 pt-[env(safe-area-inset-top,6px)] pb-1.5 relative z-20">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => handleSelectChapterScope(null)}
            className="flex items-center shrink-0 cursor-pointer"
            aria-label="Về trang chủ Thị trường vốn"
          >
            <img src="/logo.svg" alt="Logo Thị trường vốn" className="h-10 sm:h-11 w-auto" />
          </button>
          <span className="heading-bauhaus text-base sm:text-xl md:text-2xl tracking-tight text-ink truncate">
            {headerTitle}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsRemoteModalOpen(true)}
            className={`border-2 border-ink px-2.5 sm:px-3 min-h-[40px] text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow-[2px_2px_0px_#141D26] cursor-pointer whitespace-nowrap shrink-0 ${
              remotePresence.remoteCount > 0
                ? 'bg-semantic-success text-white'
                : 'bg-primary-yellow/35 text-ink hover:bg-primary hover:text-white'
            }`}
          >
            <Smartphone className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            <span>Remote{remotePresence.remoteCount > 0 ? ` (${remotePresence.remoteCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsScheduleModalOpen(true)}
            className="border-2 border-ink bg-canvas px-3 min-h-[40px] text-xs font-black uppercase tracking-wider text-ink hover:bg-ink hover:text-white transition-colors shadow-[2px_2px_0px_#141D26] cursor-pointer whitespace-nowrap shrink-0"
          >
            Lịch ôn
          </button>
          <PWAInstallButton />
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Desktop Sidebar (hidden during custom exam so the question palette has full room) */}
        {activeSession?.mode !== 'exam' && (
          <aside className="w-72 lg:w-80 xl:w-84 border-r-4 border-ink p-5 flex flex-col shrink-0 hidden md:flex overflow-hidden relative z-10 bg-white">
            <div className="flex flex-col gap-3 mb-5 shrink-0">
              <button
                type="button"
                onClick={() => setIsExamModalOpen(true)}
                className="btn-primary w-full py-3.5 px-4 flex items-center justify-center cursor-pointer"
              >
                <span className="text-sm lg:text-base tracking-wider uppercase font-bold whitespace-nowrap">
                  TẠO ĐỀ THI TÙY CHỈNH
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectChapterScope(null)}
                className={`w-full text-left px-4 py-3 min-h-[52px] border-2 border-ink font-black uppercase tracking-wider text-sm flex items-center justify-between transition-all cursor-pointer ${
                  selectedScopeChapter === null && !activeSession
                    ? 'bg-ink text-white shadow-[4px_4px_0px_#0B84D6]'
                    : 'bg-canvas text-ink hover:bg-white'
                }`}
              >
                <span>TOÀN BỘ MÔN</span>
                <span className="bg-white text-ink border-2 border-ink px-2 py-0.5 text-xs font-black tabular-nums">
                  {allQuestions.length}
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 -mr-1 scrollbar-hide">
              <ChapterList
                chapters={chapters}
                onSelectChapter={(ch) => handleSelectChapterScope(ch)}
                selectedChapter={selectedScopeChapter}
                srsRecords={srsRecords}
              />
            </div>
          </aside>
        )}

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col relative overflow-hidden bg-canvas">
          {activeSession && activeSessionChapterObj ? (
            <div className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 relative">
              {activeSession.mode === 'flashcard' ? (
                <React.Fragment key={`${activeSession.mode}_${activeSession.title}_${activeSession.filterKey}`}>
                  <FlashcardSession
                    title={activeSession.title}
                    chapterNumber={activeSession.chapterNumber}
                    filterKey={
                      activeSession.filterKey === 'custom_exam' ? 'all' : activeSession.filterKey
                    }
                    initialQuestions={activeSession.questions}
                    resumedCompletedCount={activeSession.resumedCompletedCount}
                    resumedInitialTotal={activeSession.resumedInitialTotal}
                    srsRecords={srsRecords}
                    scheduleConfig={scheduleConfig}
                    onSrsUpdated={setSrsRecords}
                    onRemoteStateChange={handleRemoteStateChange}
                    registerRemoteCommandHandler={registerRemoteCommandHandler}
                    onBack={handleBackFromSession}
                  />
                </React.Fragment>
              ) : (
                <React.Fragment key={`${activeSession.mode}_${activeSession.title}_${activeSession.filterKey}`}>
                  <Quiz
                    chapter={activeSessionChapterObj}
                    filterKey={activeSession.filterKey}
                    resumedAnswers={activeSession.resumedAnswers}
                    resumedCompletedCount={activeSession.resumedCompletedCount}
                    resumedInitialTotal={activeSession.resumedInitialTotal}
                    srsRecords={srsRecords}
                    scheduleConfig={scheduleConfig}
                    onSrsUpdated={setSrsRecords}
                    onRemoteStateChange={handleRemoteStateChange}
                    registerRemoteCommandHandler={registerRemoteCommandHandler}
                    onBack={handleBackFromSession}
                  />
                </React.Fragment>
              )}
            </div>
          ) : (
            <div
              ref={mainScrollRef}
              className="flex-1 overflow-y-auto px-3.5 py-4 sm:p-6 lg:p-8 pb-[calc(env(safe-area-inset-bottom,20px)+28px)] space-y-5 sm:space-y-6"
            >
              {/* Mobile Quick Scope & Custom Exam Bar */}
              <div className="md:hidden space-y-3">
                <button
                  type="button"
                  onClick={() => setIsExamModalOpen(true)}
                  className="btn-primary w-full py-3.5 text-sm font-bold uppercase tracking-wider cursor-pointer"
                >
                  TẠO ĐỀ THI TÙY CHỈNH
                </button>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
                  <button
                    type="button"
                    onClick={() => handleSelectChapterScope(null)}
                    className={`px-3.5 min-h-[42px] border-2 border-ink text-xs font-black uppercase whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedScopeChapter === null
                        ? 'bg-ink text-white'
                        : 'bg-white text-ink'
                    }`}
                  >
                    Toàn bộ môn ({allQuestions.length})
                  </button>
                  {chapters.map((ch) => (
                    <button
                      key={ch.chapter}
                      type="button"
                      onClick={() => handleSelectChapterScope(ch)}
                      className={`px-3.5 min-h-[42px] border-2 border-ink text-xs font-black uppercase whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                        selectedScopeChapter?.chapter === ch.chapter
                          ? 'bg-primary text-white'
                          : 'bg-white text-ink'
                      }`}
                    >
                      Ch.{ch.chapter} ({ch.questions?.length || 0})
                    </button>
                  ))}
                </div>
              </div>

              {/* StudyHub: Whole subject or selected chapter */}
              <StudyHub
                scopeTitle={currentScopeTitle}
                scopeSubtitle={currentScopeSubtitle}
                chapterNumber={selectedScopeChapter?.chapter}
                sections={selectedScopeChapter?.knowledge_map?.topics}
                sectionGroups={selectedScopeChapter?.knowledge_map?.groups}
                questions={currentScopeQuestions}
                srsRecords={srsRecords}
                savedSession={savedSession}
                onResumeSession={handleResumeSession}
                onDiscardSession={handleDiscardSession}
                onStartStudy={handleStartStudy}
                onOpenScheduleModal={() => setIsScheduleModalOpen(true)}
                onOpenTextbook={
                  selectedScopeChapter
                    ? () => setPdfModalChapter(selectedScopeChapter.chapter)
                    : undefined
                }
              />

              {/* Mobile Full Chapter List */}
              <div className="md:hidden space-y-2.5 pt-2">
                <h3 className="heading-bauhaus text-sm text-ink">DANH SÁCH CHƯƠNG</h3>
                <ChapterList
                  chapters={chapters}
                  onSelectChapter={(ch) => handleSelectChapterScope(ch)}
                  selectedChapter={selectedScopeChapter}
                  srsRecords={srsRecords}
                />
              </div>
            </div>
          )}
        </main>
      </div>

      {isExamModalOpen && (
        <ExamBuilderModal
          chapters={chapters}
          onStartExam={handleStartCustomExam}
          onClose={() => setIsExamModalOpen(false)}
        />
      )}

      <ScheduleSettingsModal
        isOpen={isScheduleModalOpen}
        config={scheduleConfig}
        onSave={handleSaveSchedule}
        onClose={() => setIsScheduleModalOpen(false)}
      />

      <RemotePairingModal
        isOpen={isRemoteModalOpen}
        roomId={hostRoomId}
        presence={remotePresence}
        onRegenerateCode={handleRegenerateRemoteCode}
        onSwitchToRemote={handleSwitchToRemote}
        onClose={() => setIsRemoteModalOpen(false)}
      />

      <PdfViewerModal
        isOpen={pdfModalChapter !== null}
        onClose={() => setPdfModalChapter(null)}
        fileUrl={pdfModalChapter ? `/slide/c${pdfModalChapter}.pdf` : ''}
        title={pdfModalChapter ? `Giáo trình Chương ${pdfModalChapter}` : 'Giáo trình'}
      />

      <OfflineIndicator />
    </div>
  );
}
