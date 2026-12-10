import React from 'react';
import { Chapter, QuestionSrsRecord } from '../types';
import { computeSrsStats } from '../utils/srsStorage';
import { ChevronRight } from 'lucide-react';

interface Props {
  chapters: Chapter[];
  onSelectChapter: (chapter: Chapter) => void;
  selectedChapter?: Chapter | null;
  srsRecords?: Record<string, QuestionSrsRecord>;
}

export default function ChapterList({
  chapters,
  onSelectChapter,
  selectedChapter,
  srsRecords = {},
}: Props) {
  return (
    <nav className="flex flex-col w-full gap-2.5">
      {chapters.map((chapter) => {
        const isSelected = selectedChapter?.chapter === chapter.chapter;
        const rawTitle = chapter.chapter_title || `Chương ${chapter.chapter}`;
        const prefix = `Chương ${chapter.chapter}: `;
        const subtitle = rawTitle.startsWith(prefix) ? rawTitle.slice(prefix.length) : rawTitle;
        const qs = chapter.questions || [];
        const stats = computeSrsStats(qs, srsRecords);
        const learned = stats.total - stats.unlearned;
        const learnedPct = stats.total > 0 ? Math.round((learned / stats.total) * 100) : 0;
        const masteredPct = stats.total > 0 ? Math.round((stats.mastered / stats.total) * 100) : 0;

        return (
          <button
            type="button"
            key={chapter.chapter}
            onClick={() => onSelectChapter(chapter)}
            className={`w-full text-left px-3.5 py-3 min-h-[60px] cursor-pointer flex items-center justify-between gap-2.5 transition-all border-2 border-ink rounded-none ${
              isSelected
                ? 'bg-primary text-white shadow-[4px_4px_0px_0px_#141D26] -translate-y-0.5'
                : 'bg-canvas hover:bg-white hover:-translate-y-0.5 hover:shadow-[3px_3px_0px_0px_#141D26]'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`block text-[11px] font-black uppercase tracking-wider leading-none ${
                    isSelected ? 'text-white/85' : 'text-primary'
                  }`}
                >
                  Chương {chapter.chapter}
                </span>
                <span
                  className={`text-[11px] font-black tabular-nums ${
                    isSelected ? 'text-white/90' : 'text-slate'
                  }`}
                >
                  {learnedPct}%
                </span>
              </div>
              <span
                className={`mt-1 block text-xs sm:text-sm font-bold leading-snug line-clamp-2 ${
                  isSelected ? 'text-white' : 'text-ink'
                }`}
              >
                {subtitle}
              </span>
              {stats.total > 0 && (
                <div className="mt-2 flex items-center gap-2">
                  <div
                    className={`flex-1 h-1.5 border flex overflow-hidden ${
                      isSelected ? 'border-white/60 bg-ink/25' : 'border-ink/40 bg-white'
                    }`}
                  >
                    {masteredPct > 0 && (
                      <div
                        className="h-full bg-semantic-success"
                        style={{ width: `${masteredPct}%` }}
                      />
                    )}
                    {learnedPct > masteredPct && (
                      <div
                        className={`h-full ${isSelected ? 'bg-primary-yellow' : 'bg-primary'}`}
                        style={{ width: `${learnedPct - masteredPct}%` }}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-bold tabular-nums shrink-0 ${
                      isSelected ? 'text-white/85' : 'text-slate'
                    }`}
                  >
                    {learned}/{stats.total}
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center justify-center min-w-[40px] h-8 px-2 border-2 border-ink text-xs sm:text-sm font-black tabular-nums ${
                  isSelected ? 'bg-white text-ink' : 'bg-surface-soft text-ink'
                }`}
              >
                {qs.length}
              </span>
              <ChevronRight
                className={`w-4 h-4 ${isSelected ? 'text-white' : 'text-slate'}`}
                strokeWidth={3}
              />
            </div>
          </button>
        );
      })}
      {(!chapters || chapters.length === 0) && (
        <div className="p-6 text-center text-sm text-ink font-bold uppercase border-2 border-ink bg-white">
          Chưa có dữ liệu chương
        </div>
      )}
    </nav>
  );
}
