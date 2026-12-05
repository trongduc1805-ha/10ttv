import React, { useMemo, useState } from 'react';
import {
  Question,
  QuestionFilterGroup,
  QuestionSrsRecord,
  SavedStudySession,
  UnlearnedLimitOption,
} from '../types';
import {
  buildPriorityQueue,
  computeSrsStats,
  FILTER_GROUP_LABELS,
  filterQuestionsByGroup,
} from '../utils/srsStorage';
import { audioEngine } from '../utils/audioEngine';

interface StudyHubProps {
  scopeTitle: string;
  scopeSubtitle: string;
  chapterNumber?: number;
  sections?: string[];
  questions: Question[];
  srsRecords: Record<string, QuestionSrsRecord>;
  savedSession: SavedStudySession | null;
  onResumeSession: () => void;
  onDiscardSession: () => void;
  onStartStudy: (params: {
    mode: 'quiz' | 'flashcard';
    title: string;
    chapterNumber?: number;
    filterKey: QuestionFilterGroup | 'priority';
    questions: Question[];
  }) => void;
  onOpenScheduleModal: () => void;
  onOpenTextbook?: () => void;
}

const UNLEARNED_OPTIONS: Array<{ value: UnlearnedLimitOption; label: string }> = [
  { value: 0, label: '0' },
  { value: 5, label: '5' },
  { value: 10, label: '10' },
  { value: 15, label: '15' },
  { value: 20, label: '20' },
  { value: 'all', label: 'Tất cả' },
];

export default function StudyHub({
  scopeTitle,
  scopeSubtitle,
  chapterNumber,
  sections,
  questions,
  srsRecords,
  savedSession,
  onResumeSession,
  onDiscardSession,
  onStartStudy,
  onOpenScheduleModal,
  onOpenTextbook,
}: StudyHubProps) {
  const [studyMode, setStudyMode] = useState<'quiz' | 'flashcard'>('quiz');
  const [unlearnedLimit, setUnlearnedLimit] = useState<UnlearnedLimitOption>(10);

  const stats = useMemo(
    () => computeSrsStats(questions, srsRecords),
    [questions, srsRecords]
  );

  const priorityQueue = useMemo(
    () => buildPriorityQueue(questions, srsRecords, unlearnedLimit),
    [questions, srsRecords, unlearnedLimit]
  );

  const sectionStats = useMemo(() => {
    if (!chapterNumber || !sections || sections.length === 0) return [];
    return sections.map((secTitle) => {
      const secQuestions = questions.filter((q) => q.knowledge_area === secTitle);
      const secSrs = computeSrsStats(secQuestions, srsRecords);
      return {
        title: secTitle,
        questions: secQuestions,
        total: secSrs.total,
        mastered: secSrs.mastered,
        due: secSrs.due,
      };
    });
  }, [chapterNumber, sections, questions, srsRecords]);

  const filterCards: Array<{
    key: QuestionFilterGroup;
    label: string;
    count: number;
    hint: string;
    cardStyle: string;
    countStyle: string;
  }> = [
    {
      key: 'all',
      label: FILTER_GROUP_LABELS.all,
      count: stats.total,
      hint: 'Tất cả câu trong phạm vi',
      cardStyle: 'bg-white',
      countStyle: 'text-ink',
    },
    {
      key: 'due',
      label: FILTER_GROUP_LABELS.due,
      count: stats.due,
      hint: 'Đã tới giờ hẹn ôn lại',
      cardStyle: stats.due > 0 ? 'bg-primary-yellow/20' : 'bg-white',
      countStyle: stats.due > 0 ? 'text-ink' : 'text-slate',
    },
    {
      key: 'wrong',
      label: FILTER_GROUP_LABELS.wrong,
      count: stats.wrong,
      hint: 'Ưu tiên câu sai nhiều lần',
      cardStyle: stats.wrong > 0 ? 'bg-semantic-error/10' : 'bg-white',
      countStyle: stats.wrong > 0 ? 'text-semantic-error' : 'text-slate',
    },
    {
      key: 'unlearned',
      label: FILTER_GROUP_LABELS.unlearned,
      count: stats.unlearned,
      hint: 'Chưa từng làm lần nào',
      cardStyle: 'bg-white',
      countStyle: 'text-primary',
    },
    {
      key: 'unmastered',
      label: FILTER_GROUP_LABELS.unmastered,
      count: stats.unmastered,
      hint: 'Làm sai gần nhất hoặc Mức 1–3',
      cardStyle: 'bg-white',
      countStyle: 'text-ink',
    },
    {
      key: 'mastered',
      label: FILTER_GROUP_LABELS.mastered,
      count: stats.mastered,
      hint: 'Đúng gần nhất & ở Mức 4',
      cardStyle: stats.mastered > 0 ? 'bg-semantic-success/10' : 'bg-white',
      countStyle: stats.mastered > 0 ? 'text-semantic-success' : 'text-slate',
    },
    {
      key: 'level_1',
      label: 'Mức 1 · Rất khó',
      count: stats.level1,
      hint: 'Cần lặp lại nhanh',
      cardStyle: 'bg-white',
      countStyle: stats.level1 > 0 ? 'text-semantic-error' : 'text-slate',
    },
    {
      key: 'level_2',
      label: 'Mức 2 · Khó',
      count: stats.level2,
      hint: 'Nhớ chưa chắc',
      cardStyle: 'bg-white',
      countStyle: 'text-ink',
    },
    {
      key: 'level_3',
      label: 'Mức 3 · Khá nhớ',
      count: stats.level3,
      hint: 'Đang củng cố',
      cardStyle: 'bg-white',
      countStyle: stats.level3 > 0 ? 'text-primary' : 'text-slate',
    },
    {
      key: 'level_4',
      label: 'Mức 4 · Đã thuộc',
      count: stats.level4,
      hint: 'Giãn cách ôn dài hơn',
      cardStyle: 'bg-white',
      countStyle: stats.level4 > 0 ? 'text-semantic-success' : 'text-slate',
    },
  ];

  const handleLaunchFilter = (filterKey: QuestionFilterGroup) => {
    audioEngine.unlockSync();
    const filtered = filterQuestionsByGroup(questions, srsRecords, filterKey);
    if (filtered.length === 0) return;

    onStartStudy({
      mode: studyMode,
      title: `${scopeTitle} · ${FILTER_GROUP_LABELS[filterKey]}`,
      chapterNumber,
      filterKey,
      questions: filtered,
    });
  };

  const handleLaunchPriority = () => {
    audioEngine.unlockSync();
    if (priorityQueue.length === 0) return;
    onStartStudy({
      mode: studyMode,
      title: `${scopeTitle} · Phiên ôn ưu tiên`,
      chapterNumber,
      filterKey: 'priority',
      questions: priorityQueue,
    });
  };

  const handleLaunchSection = (secTitle: string, secQuestions: Question[]) => {
    audioEngine.unlockSync();
    if (secQuestions.length === 0) return;
    onStartStudy({
      mode: studyMode,
      title: `Chương ${chapterNumber} · ${secTitle}`,
      chapterNumber,
      filterKey: 'all',
      questions: secQuestions,
    });
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5 sm:space-y-6">
      {/* Resume Saved Session Banner */}
      {savedSession && (
        <div className="bg-primary-yellow/25 border-2 sm:border-[3px] border-ink p-4 sm:p-5 shadow-[4px_4px_0px_#141D26] flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-ink/75">
              Phiên học đang làm dở · {savedSession.mode === 'flashcard' ? 'Flashcard' : 'Trắc nghiệm'}
            </p>
            <p className="font-black text-base sm:text-lg text-ink truncate mt-0.5">
              {savedSession.title}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-ink/80 mt-0.5 tabular-nums">
              Còn lại {savedSession.queueUids.length} câu (đã xong {savedSession.completedCount}/
              {savedSession.initialTotal})
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onDiscardSession}
              className="border-2 border-ink bg-white px-4 min-h-[44px] text-xs font-bold uppercase tracking-wider hover:bg-surface-soft cursor-pointer"
            >
              Xóa phiên
            </button>
            <button
              type="button"
              onClick={onResumeSession}
              className="btn-primary px-5 min-h-[44px] text-xs sm:text-sm cursor-pointer"
            >
              Tiếp tục
            </button>
          </div>
        </div>
      )}

      {/* Scope Header & Study Mode Toggle */}
      <div className="bg-white border-2 sm:border-[3px] border-ink p-4 sm:p-6 shadow-[4px_4px_0px_#141D26] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="heading-bauhaus text-xl sm:text-2xl lg:text-3xl text-ink leading-snug text-balance">
            {scopeTitle}
          </h2>
          <p className="text-xs sm:text-sm font-medium text-slate mt-1.5 tabular-nums">
            {scopeSubtitle}
            {sectionStats.length > 0 ? ` · ${sectionStats.length} mục` : ''} · Tổng {stats.total} · Đã thuộc {stats.mastered} · Chưa học{' '}
            {stats.unlearned}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="grid grid-cols-2 sm:inline-flex border-2 border-ink bg-canvas p-1">
            <button
              type="button"
              onClick={() => setStudyMode('quiz')}
              className={`px-3.5 min-h-[40px] text-xs font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                studyMode === 'quiz' ? 'bg-ink text-white' : 'text-ink hover:bg-white'
              }`}
            >
              Trắc nghiệm SRS
            </button>
            <button
              type="button"
              onClick={() => setStudyMode('flashcard')}
              className={`px-3.5 min-h-[40px] text-xs font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                studyMode === 'flashcard' ? 'bg-ink text-white' : 'text-ink hover:bg-white'
              }`}
            >
              Flashcard
            </button>
          </div>

          {chapterNumber && onOpenTextbook && (
            <button
              type="button"
              onClick={onOpenTextbook}
              className="border-2 border-ink bg-primary-yellow/30 px-4 min-h-[48px] text-xs font-black uppercase tracking-wider text-ink hover:bg-primary-yellow/55 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Xem giáo trình
            </button>
          )}

          <button
            type="button"
            onClick={onOpenScheduleModal}
            className="border-2 border-ink bg-white px-4 min-h-[48px] sm:min-h-[48px] text-xs font-black uppercase tracking-wider hover:bg-surface-soft transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Cài đặt lịch ôn
          </button>
        </div>
      </div>

      {/* Priority Review Session Card */}
      <div className="bg-white border-2 sm:border-[3px] border-ink p-4 sm:p-6 shadow-[4px_4px_0px_#141D26]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h3 className="heading-bauhaus text-lg sm:text-xl text-ink">PHIÊN ÔN ƯU TIÊN</h3>
              <span className="text-xs font-bold text-primary tabular-nums">
                {stats.priorityCount} câu cần ôn ngay (đến hạn, mức 1, vừa sai)
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate leading-relaxed">
              Tự động gom câu đến hạn ôn, câu Mức 1 hoặc vừa trả lời sai, kết hợp thêm số câu chưa học bên dưới.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              <span className="text-xs font-black uppercase tracking-wide text-ink mr-1 w-full sm:w-auto">
                Thêm câu chưa học:
              </span>
              {UNLEARNED_OPTIONS.map((opt) => {
                const active = unlearnedLimit === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setUnlearnedLimit(opt.value)}
                    className={`min-w-[44px] min-h-[40px] px-2.5 border-2 border-ink text-xs font-black tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary text-white shadow-[2px_2px_0px_#141D26]'
                        : 'bg-canvas text-ink hover:bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={priorityQueue.length === 0}
            onClick={handleLaunchPriority}
            className="btn-primary w-full lg:w-auto px-6 py-4 text-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:translate-y-0 tabular-nums"
          >
            BẮT ĐẦU ÔN ƯU TIÊN ({priorityQueue.length} CÂU)
          </button>
        </div>
      </div>

      {/* Classification & Level Filter Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="heading-bauhaus text-base sm:text-lg text-ink">
            PHÂN LOẠI &amp; LỌC THEO NHÓM CÂU HỎI
          </h3>
          <span className="text-xs font-bold text-slate">
            Chế độ: {studyMode === 'flashcard' ? 'Flashcard lật thẻ' : 'Trắc nghiệm SRS'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {filterCards.map((card) => {
            const disabled = card.count === 0;
            return (
              <button
                key={card.key}
                type="button"
                disabled={disabled}
                onClick={() => handleLaunchFilter(card.key)}
                className={`p-3.5 border-2 border-ink text-left flex flex-col justify-between min-h-[96px] transition-all ${
                  disabled
                    ? 'bg-surface-soft opacity-55 cursor-not-allowed'
                    : `${card.cardStyle} shadow-[3px_3px_0px_#141D26] hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_#141D26] cursor-pointer`
                }`}
              >
                <span className="text-xs font-black uppercase tracking-tight text-ink leading-snug">
                  {card.label}
                </span>
                <div className="mt-2">
                  <p className={`text-2xl font-black tabular-nums leading-none ${card.countStyle}`}>
                    {card.count}
                  </p>
                  <p className="text-[11px] font-medium text-slate mt-1 line-clamp-1">
                    {card.hint}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section-Level Filter Grid (visible when a specific chapter is selected) */}
      {sectionStats.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="heading-bauhaus text-base sm:text-lg text-ink">
              LỌC THEO MỤC GIÁO TRÌNH CHƯƠNG {chapterNumber}
            </h3>
            <span className="text-xs font-bold text-slate tabular-nums">
              {sectionStats.filter((s) => s.total > 0).length}/{sectionStats.length} mục có câu hỏi
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
            {sectionStats.map((sec) => {
              const disabled = sec.total === 0;
              return (
                <button
                  key={sec.title}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleLaunchSection(sec.title, sec.questions)}
                  className={`p-3.5 sm:p-4 border-2 border-ink text-left flex items-center justify-between gap-3 min-h-[76px] transition-all ${
                    disabled
                      ? 'bg-surface-soft opacity-55 cursor-not-allowed'
                      : 'bg-white shadow-[3px_3px_0px_#141D26] hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_#141D26] cursor-pointer'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-bold text-ink leading-snug line-clamp-2">
                      {sec.title}
                    </p>
                    <p className="text-xs font-medium text-slate mt-1 tabular-nums">
                      {disabled
                        ? 'Chưa có câu hỏi trong mục này'
                        : `Đã thuộc ${sec.mastered}/${sec.total}${sec.due > 0 ? ` · Đến hạn ${sec.due}` : ''}`}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 min-w-[48px] px-2.5 py-1.5 border-2 border-ink text-sm font-black text-center tabular-nums ${
                      disabled ? 'bg-canvas text-slate' : 'bg-surface-soft text-ink'
                    }`}
                  >
                    {sec.total}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
