import React, { useState, useEffect, useCallback } from 'react';
import { Chapter, Question } from '../types';
import { X, Play, RotateCcw, Clock, AlertCircle, Minus, Plus } from 'lucide-react';

interface Props {
  chapters: Chapter[];
  onStartExam: (examChapter: Chapter) => void;
  onClose: () => void;
}

export default function ExamBuilderModal({ chapters, onStartExam, onClose }: Props) {
  const totalAvailable = chapters.reduce((sum, c) => sum + (c.questions?.length || 0), 0);

  const [structure, setStructure] = useState<Record<number, number>>({});
  const [timeLimitOption, setTimeLimitOption] = useState<number>(45);

  const buildProportionalStructure = useCallback(
    (targetTotal: number): Record<number, number> => {
      const result: Record<number, number> = {};
      chapters.forEach((c) => {
        result[c.chapter] = 0;
      });

      if (totalAvailable <= 0 || targetTotal <= 0) {
        return result;
      }

      const cappedTarget = Math.min(targetTotal, totalAvailable);
      let assigned = 0;

      chapters.forEach((c) => {
        const cap = c.questions?.length || 0;
        if (cap === 0) return;
        const share = Math.min(cap, Math.floor((cap / totalAvailable) * cappedTarget));
        result[c.chapter] = share;
        assigned += share;
      });

      // Distribute remaining slots one by one to chapters with remaining capacity
      let remaining = cappedTarget - assigned;
      while (remaining > 0) {
        let progressed = false;
        for (const c of chapters) {
          if (remaining <= 0) break;
          const cap = c.questions?.length || 0;
          if ((result[c.chapter] || 0) < cap) {
            result[c.chapter] = (result[c.chapter] || 0) + 1;
            remaining -= 1;
            progressed = true;
          }
        }
        if (!progressed) break;
      }

      return result;
    },
    [chapters, totalAvailable]
  );

  useEffect(() => {
    setStructure(buildProportionalStructure(40));
  }, [buildProportionalStructure]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const updateCount = (chapterNumber: number, delta: number) => {
    setStructure((prev) => {
      const maxAvailable = chapters.find((c) => c.chapter === chapterNumber)?.questions?.length || 0;
      const current = prev[chapterNumber] || 0;
      const next = Math.max(0, Math.min(maxAvailable, current + delta));
      return { ...prev, [chapterNumber]: next };
    });
  };

  const setExactCount = (chapterNumber: number, rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '');
    const parsed = digitsOnly === '' ? 0 : parseInt(digitsOnly, 10);
    const maxAvailable = chapters.find((c) => c.chapter === chapterNumber)?.questions?.length || 0;
    const clamped = Math.max(0, Math.min(maxAvailable, Number.isNaN(parsed) ? 0 : parsed));
    setStructure((prev) => ({ ...prev, [chapterNumber]: clamped }));
  };

  const applyAllQuestions = () => {
    const next: Record<number, number> = {};
    chapters.forEach((c) => {
      next[c.chapter] = c.questions?.length || 0;
    });
    setStructure(next);
  };

  const resetSelection = () => {
    const next: Record<number, number> = {};
    chapters.forEach((c) => {
      next[c.chapter] = 0;
    });
    setStructure(next);
  };

  const totalSelected = Object.values(structure).reduce<number>(
    (sum, count) => sum + (Number(count) || 0),
    0
  );

  const handleStart = () => {
    if (totalSelected === 0) return;
    let examQuestions: Question[] = [];

    chapters.forEach((c) => {
      const count = structure[c.chapter] || 0;
      if (count > 0 && c.questions && c.questions.length > 0) {
        const shuffled = [...c.questions].sort(() => 0.5 - Math.random());
        examQuestions = [...examQuestions, ...shuffled.slice(0, count)];
      }
    });

    examQuestions = examQuestions.sort(() => 0.5 - Math.random());

    const examChapter: Chapter = {
      chapter: 999,
      chapter_title: `Đề thi tùy chỉnh (${examQuestions.length} câu)`,
      timeLimit: timeLimitOption > 0 ? timeLimitOption * 60 : undefined,
      questions: examQuestions,
    };

    onStartExam(examChapter);
  };

  return (
    <div
      className="fixed inset-0 bg-ink/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border-4 border-ink shadow-[8px_8px_0px_#141D26] w-full max-w-2xl max-h-[90vh] flex flex-col relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 md:p-5 border-b-4 border-ink bg-surface shrink-0 relative overflow-hidden">
          <div className="relative z-10 min-w-0 pr-3">
            <h2 className="heading-bauhaus text-xl md:text-2xl tracking-tighter text-ink truncate">
              TẠO ĐỀ THI TÙY CHỈNH
            </h2>
            <p className="text-xs md:text-sm font-medium text-slate truncate mt-0.5">
              Phân bổ số lượng câu hỏi theo từng chương và thiết lập thời gian
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-10 h-10 border-2 border-ink flex items-center justify-center bg-white hover:bg-ink hover:text-white transition-colors relative z-10 shrink-0 cursor-pointer"
          >
            <X strokeWidth={3} className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 md:p-6 overflow-y-auto flex-1 space-y-4">
          {/* Quick Presets Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-ink">
            <span className="text-xs font-black uppercase tracking-wider text-ink">
              Chọn nhanh cấu trúc
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={totalAvailable === 0}
                onClick={() => setStructure(buildProportionalStructure(40))}
                className="px-3 min-h-[38px] text-xs font-bold uppercase tracking-wide border-2 border-ink bg-primary text-white hover:-translate-y-0.5 hover:shadow-[2px_2px_0px_#141D26] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none whitespace-nowrap shrink-0"
              >
                Đề 40 câu
              </button>
              <button
                type="button"
                disabled={totalAvailable === 0}
                onClick={() => setStructure(buildProportionalStructure(60))}
                className="px-3 min-h-[38px] text-xs font-bold uppercase tracking-wide border-2 border-ink bg-semantic-success text-white hover:-translate-y-0.5 hover:shadow-[2px_2px_0px_#141D26] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none whitespace-nowrap shrink-0"
              >
                Đề 60 câu
              </button>
              <button
                type="button"
                disabled={totalAvailable === 0}
                onClick={applyAllQuestions}
                className="px-3 min-h-[38px] text-xs font-bold uppercase tracking-wide border-2 border-ink bg-primary-yellow text-ink hover:-translate-y-0.5 hover:shadow-[2px_2px_0px_#141D26] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none whitespace-nowrap shrink-0"
              >
                Tất cả ({totalAvailable})
              </button>
              <button
                type="button"
                disabled={totalSelected === 0}
                onClick={resetSelection}
                className="px-3 min-h-[38px] text-xs font-bold uppercase tracking-wide border-2 border-ink bg-white text-ink hover:bg-surface-soft transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.5} />
                Đặt lại
              </button>
            </div>
          </div>

          {totalAvailable === 0 && (
            <div className="border-2 border-ink bg-canvas p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" strokeWidth={2.5} />
              <div className="text-sm text-ink leading-snug">
                <p className="font-bold">Ngân hàng câu hỏi hiện đang trống</p>
                <p className="text-slate mt-0.5">
                  Cả 9 tệp JSON theo chương chưa có câu hỏi. Sau khi thêm dữ liệu câu hỏi, bạn có thể tùy chỉnh số lượng từng chương tại đây.
                </p>
              </div>
            </div>
          )}

          {/* Chapter Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {chapters.map((chapter) => {
              const count = structure[chapter.chapter] || 0;
              const maxAvailable = chapter.questions?.length || 0;
              const isSelected = count > 0;

              return (
                <div
                  key={chapter.chapter}
                  className={`p-3.5 border-2 border-ink transition-all flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-primary-yellow/25 shadow-[3px_3px_0px_#141D26]'
                      : 'bg-white hover:bg-canvas'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-black uppercase tracking-wider text-primary leading-none">
                      Chương {chapter.chapter}
                    </p>
                    <p className="font-bold text-sm text-ink leading-snug line-clamp-2 mt-1">
                      {(chapter.chapter_title || '').replace(`Chương ${chapter.chapter}: `, '') ||
                        `Chương ${chapter.chapter}`}
                    </p>
                    <p className="text-xs font-semibold text-slate mt-1 tabular-nums">
                      Kho: {maxAvailable} câu
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCount(chapter.chapter, -1)}
                      disabled={count <= 0}
                      aria-label={`Giảm số câu Chương ${chapter.chapter}`}
                      className="w-10 h-10 border-2 border-ink bg-white hover:bg-semantic-error hover:text-white flex items-center justify-center text-ink disabled:opacity-35 disabled:hover:bg-white disabled:hover:text-ink transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Minus strokeWidth={3} className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label={`Số câu Chương ${chapter.chapter}`}
                      value={count}
                      disabled={maxAvailable === 0}
                      onChange={(e) => setExactCount(chapter.chapter, e.target.value)}
                      className="w-11 h-10 border-2 border-ink bg-white text-center font-black text-base tabular-nums text-ink outline-none focus:bg-primary-yellow/20 disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => updateCount(chapter.chapter, 1)}
                      disabled={count >= maxAvailable}
                      aria-label={`Tăng số câu Chương ${chapter.chapter}`}
                      className="w-10 h-10 border-2 border-ink bg-white hover:bg-primary hover:text-white flex items-center justify-center text-ink disabled:opacity-35 disabled:hover:bg-white disabled:hover:text-ink transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Plus strokeWidth={3} className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 md:p-5 border-t-4 border-ink bg-canvas shrink-0 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold uppercase tracking-wide text-ink">
                Tổng số câu:
              </span>
              <span className="bg-primary-yellow border-2 border-ink px-3 py-1 font-black text-base tabular-nums shadow-[2px_2px_0px_#141D26]">
                {totalSelected} / {totalAvailable} câu
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <label
                htmlFor="exam-time-limit"
                className="text-sm font-bold uppercase tracking-wide text-ink flex items-center gap-1.5 whitespace-nowrap"
              >
                <Clock className="w-4 h-4" strokeWidth={2.5} />
                Thời gian:
              </label>
              <select
                id="exam-time-limit"
                value={timeLimitOption}
                onChange={(e) => setTimeLimitOption(Number(e.target.value))}
                className="border-2 border-ink bg-white px-3 py-1.5 font-bold text-sm text-ink cursor-pointer shadow-[2px_2px_0px_#141D26] outline-none"
              >
                <option value={0}>Không giới hạn</option>
                <option value={15}>15 phút</option>
                <option value={30}>30 phút</option>
                <option value={45}>45 phút</option>
                <option value={60}>60 phút</option>
                <option value={90}>90 phút</option>
                <option value={120}>120 phút</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStart}
            disabled={totalSelected === 0}
            className="btn-primary w-full py-3.5 text-base flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:translate-y-0"
          >
            <Play fill="currentColor" strokeWidth={2.5} className="w-5 h-5" />
            <span>
              {totalSelected > 0 ? `BẮT ĐẦU LÀM BÀI (${totalSelected} CÂU)` : 'BẮT ĐẦU LÀM BÀI'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
