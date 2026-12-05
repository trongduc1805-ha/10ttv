import React from 'react';
import { Chapter } from '../types';
import { ChevronRight } from 'lucide-react';

interface Props {
  chapters: Chapter[];
  onSelectChapter: (chapter: Chapter) => void;
  selectedChapter?: Chapter | null;
}

export default function ChapterList({ chapters, onSelectChapter, selectedChapter }: Props) {
  return (
    <nav className="flex flex-col w-full gap-2.5">
      {chapters.map((chapter) => {
        const isSelected = selectedChapter?.chapter === chapter.chapter;
        const displayTitle = chapter.chapter_title || `Chương ${chapter.chapter}`;
        return (
          <button
            type="button"
            key={chapter.chapter}
            onClick={() => onSelectChapter(chapter)}
            className={`w-full text-left px-4 py-3 min-h-[52px] cursor-pointer flex items-center justify-between transition-all border-2 border-ink rounded-none ${
              isSelected
                ? 'bg-primary text-white shadow-[4px_4px_0px_0px_#141D26] -translate-y-0.5'
                : 'bg-canvas hover:bg-white hover:-translate-y-0.5 hover:shadow-[3px_3px_0px_0px_#141D26]'
            }`}
          >
            <span
              className={`text-sm sm:text-base font-bold uppercase tracking-wide line-clamp-1 leading-tight pr-3 ${
                isSelected ? 'text-white' : 'text-ink'
              }`}
            >
              {displayTitle}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex items-center justify-center min-w-[40px] h-8 px-2 border-2 border-ink text-xs sm:text-sm font-black tabular-nums ${
                  isSelected ? 'bg-white text-ink' : 'bg-surface-soft text-ink'
                }`}
              >
                {chapter.questions?.length || 0}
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
