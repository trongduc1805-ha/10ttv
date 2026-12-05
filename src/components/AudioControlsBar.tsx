import React from 'react';
import { ArrowLeft, Square, Volume2, VolumeX } from 'lucide-react';
import { AudioPreferences } from '../types';

interface AudioControlsBarProps {
  onBack: () => void;
  isSpeaking: boolean;
  autoplayBlocked?: boolean;
  onSpeakQuestion?: () => void;
  onStopSpeaking: () => void;
  prefs: AudioPreferences;
  onUpdatePrefs: (partial: Partial<AudioPreferences>) => void;
  currentIndex: number;
  totalCount: number;
  timeLeft?: number | null;
  showSfxToggle?: boolean;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function AudioControlsBar({
  onBack,
  isSpeaking,
  autoplayBlocked = false,
  onSpeakQuestion,
  onStopSpeaking,
  prefs,
  onUpdatePrefs,
  currentIndex,
  totalCount,
  timeLeft = null,
  showSfxToggle = true,
}: AudioControlsBarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 mb-5 sm:mb-6 pt-1">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center text-ink hover:text-primary transition-colors group shrink-0 min-h-[44px] pr-2 cursor-pointer"
        >
          <ArrowLeft
            strokeWidth={2.5}
            className="w-5 h-5 sm:w-6 sm:h-6 mr-1.5 group-hover:-translate-x-1 transition-transform"
          />
          <span className="font-sans text-sm sm:text-base font-bold border-b-2 border-transparent group-hover:border-primary">
            Quay lại
          </span>
        </button>

        {/* Mobile quick counter + timer visible right next to back button */}
        <div className="flex sm:hidden items-center gap-2 shrink-0">
          {timeLeft !== null && (
            <div className="bg-surface-soft border-2 border-ink shadow-[2px_2px_0px_#141D26] font-display font-black text-sm px-2.5 min-h-[38px] flex items-center text-semantic-error tabular-nums whitespace-nowrap">
              {formatTimer(timeLeft)}
            </div>
          )}
          <div className="bg-white border-2 border-ink shadow-[2px_2px_0px_#141D26] font-sans text-sm px-2.5 min-h-[38px] flex items-center tabular-nums whitespace-nowrap">
            <span className="font-black">{Math.min(currentIndex, totalCount)}</span>
            <span className="mx-1 text-slate">/</span>
            <span className="font-bold">{totalCount}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2">
        {isSpeaking ? (
          <button
            type="button"
            onClick={onStopSpeaking}
            className="bg-semantic-error text-white border-2 border-ink shadow-[2px_2px_0px_#141D26] px-3 min-h-[40px] flex items-center gap-1.5 text-xs font-black uppercase tracking-wider cursor-pointer hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            Dừng
          </button>
        ) : (
          onSpeakQuestion && (
            <button
              type="button"
              onClick={onSpeakQuestion}
              className={`border-2 border-ink shadow-[2px_2px_0px_#141D26] px-3 min-h-[40px] flex items-center gap-1.5 text-xs font-black uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                autoplayBlocked
                  ? 'bg-primary text-white hover:bg-[#0671BC]'
                  : 'bg-white text-ink hover:bg-surface-soft'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              {autoplayBlocked ? 'Chạm để đọc' : 'Đọc câu'}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onUpdatePrefs({ autoReadQuestion: !prefs.autoReadQuestion })}
          className={`border-2 border-ink shadow-[2px_2px_0px_#141D26] px-2.5 sm:px-3 min-h-[40px] text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            prefs.autoReadQuestion ? 'bg-primary-yellow text-ink' : 'bg-white text-slate hover:bg-surface-soft'
          }`}
        >
          Tự đọc: {prefs.autoReadQuestion ? 'Bật' : 'Tắt'}
        </button>

        {showSfxToggle && (
          <button
            type="button"
            onClick={() => onUpdatePrefs({ sfxEnabled: !prefs.sfxEnabled })}
            className={`border-2 border-ink shadow-[2px_2px_0px_#141D26] px-2.5 sm:px-3 min-h-[40px] text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              prefs.sfxEnabled ? 'bg-white text-ink' : 'bg-surface-soft text-slate'
            }`}
          >
            Âm báo: {prefs.sfxEnabled ? 'Bật' : 'Tắt'}
          </button>
        )}

        <button
          type="button"
          onClick={() => onUpdatePrefs({ bgmEnabled: !prefs.bgmEnabled })}
          className={`border-2 border-ink shadow-[2px_2px_0px_#141D26] px-2.5 sm:px-3 min-h-[40px] text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            prefs.bgmEnabled ? 'bg-white text-ink' : 'bg-surface-soft text-slate'
          }`}
        >
          {prefs.bgmEnabled ? (
            <Volume2 className="w-4 h-4 text-primary shrink-0" />
          ) : (
            <VolumeX className="w-4 h-4 text-slate shrink-0" />
          )}
          Nhạc: {prefs.bgmEnabled ? 'Bật' : 'Tắt'}
        </button>

        <div className="hidden lg:flex items-center gap-2 bg-white border-2 border-ink shadow-[2px_2px_0px_#141D26] px-2.5 min-h-[40px]">
          <span className="text-xs font-bold uppercase">Vol</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            aria-label="Âm lượng"
            value={prefs.volume}
            onChange={(e) => onUpdatePrefs({ volume: parseFloat(e.target.value) })}
            className="w-16 h-2 bg-surface-soft appearance-none cursor-pointer accent-primary border border-ink"
          />
        </div>

        {timeLeft !== null && (
          <div className="hidden sm:flex bg-surface-soft border-2 border-ink shadow-[2px_2px_0px_#141D26] font-display font-black text-base px-3 min-h-[40px] items-center text-semantic-error tabular-nums whitespace-nowrap shrink-0">
            {formatTimer(timeLeft)}
          </div>
        )}

        <div className="hidden sm:flex bg-white border-2 border-ink shadow-[2px_2px_0px_#141D26] font-sans text-base px-3 min-h-[40px] items-center tabular-nums whitespace-nowrap shrink-0">
          <span className="font-black">{Math.min(currentIndex, totalCount)}</span>
          <span className="mx-1 text-slate">/</span>
          <span className="font-bold">{totalCount}</span>
        </div>
      </div>
    </div>
  );
}
