import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { SrsPresetId, SrsScheduleConfig } from '../types';
import { SRS_PRESETS } from '../utils/srsStorage';

interface ScheduleSettingsModalProps {
  isOpen: boolean;
  config: SrsScheduleConfig;
  onSave: (nextConfig: SrsScheduleConfig) => void;
  onClose: () => void;
}

const PRESET_CARDS: Array<{
  id: Exclude<SrsPresetId, 'custom'>;
  title: string;
  rangeLabel: string;
  detail: string;
}> = [
  {
    id: 'express',
    title: 'Siêu tốc',
    rangeLabel: '1 – 60 phút',
    detail: '1p · 3p · 10p · 20p → 60p',
  },
  {
    id: 'urgent',
    title: 'Gấp (Mặc định)',
    rangeLabel: '3 – 180 phút',
    detail: '3p · 10p · 30p · 60p → 180p',
  },
  {
    id: 'balanced',
    title: 'Vừa',
    rangeLabel: '5 – 360 phút',
    detail: '5p · 15p · 60p · 120p → 360p',
  },
];

export default function ScheduleSettingsModal({
  isOpen,
  config,
  onSave,
  onClose,
}: ScheduleSettingsModalProps) {
  const [draft, setDraft] = useState<SrsScheduleConfig>(config);

  useEffect(() => {
    if (isOpen) {
      setDraft(config);
    }
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const applyPreset = (presetId: Exclude<SrsPresetId, 'custom'>) => {
    setDraft({ ...SRS_PRESETS[presetId] });
  };

  const updateField = (field: keyof Omit<SrsScheduleConfig, 'preset'>, rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '');
    const num = digits === '' ? 1 : Math.max(1, parseInt(digits, 10));
    setDraft((prev) => ({
      ...prev,
      preset: 'custom',
      [field]: num,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeMax = Math.max(draft.level4StartMinutes, draft.level4MaxMinutes);
    onSave({
      ...draft,
      level4MaxMinutes: safeMax,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-ink/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border-4 border-ink shadow-[8px_8px_0px_#141D26] w-full max-w-xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 md:p-5 border-b-4 border-ink bg-white shrink-0">
          <div>
            <h2 className="heading-bauhaus text-xl md:text-2xl text-ink">CÀI ĐẶT LỊCH ÔN</h2>
            <p className="text-xs md:text-sm font-medium text-slate mt-0.5">
              Tùy chỉnh khoảng cách hẹn ôn lại theo phút cho 4 mức độ nhớ
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-10 h-10 border-2 border-ink flex items-center justify-center bg-white hover:bg-ink hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X strokeWidth={3} className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 md:p-6 overflow-y-auto space-y-6">
          {/* Quick Presets */}
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-ink mb-2.5">
              Chọn nhanh gói lịch ôn
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PRESET_CARDS.map((card) => {
                const isActive = draft.preset === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => applyPreset(card.id)}
                    className={`p-3 border-2 border-ink text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-primary-yellow shadow-[3px_3px_0px_#141D26]'
                        : 'bg-canvas hover:bg-white'
                    }`}
                  >
                    <p className="font-black text-sm text-ink">{card.title}</p>
                    <p className="text-xs font-bold text-primary mt-0.5 tabular-nums">
                      {card.rangeLabel}
                    </p>
                    <p className="text-[11px] font-medium text-slate mt-1 tabular-nums">
                      {card.detail}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Intervals */}
          <div className="space-y-3 pt-2 border-t-2 border-ink/15">
            <p className="text-xs font-black uppercase tracking-wider text-ink">
              Tùy chỉnh chi tiết (đơn vị: phút)
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="border-2 border-ink border-t-4 border-t-semantic-error p-3 bg-white flex flex-col gap-1.5">
                <span className="text-xs font-black uppercase text-ink">
                  Mức 1 · Rất khó
                </span>
                <span className="text-[11px] text-slate">
                  Lặp lại trong phiên + hẹn ôn sau
                </span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={draft.level1Minutes}
                  onChange={(e) => updateField('level1Minutes', e.target.value)}
                  className="border-2 border-ink px-3 py-2 font-black text-base tabular-nums bg-canvas outline-none focus:bg-white"
                />
              </label>

              <label className="border-2 border-ink border-t-4 border-t-primary-yellow p-3 bg-white flex flex-col gap-1.5">
                <span className="text-xs font-black uppercase text-ink">
                  Mức 2 · Khó
                </span>
                <span className="text-[11px] text-slate">
                  Hẹn ôn lại sau số phút
                </span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={draft.level2Minutes}
                  onChange={(e) => updateField('level2Minutes', e.target.value)}
                  className="border-2 border-ink px-3 py-2 font-black text-base tabular-nums bg-canvas outline-none focus:bg-white"
                />
              </label>

              <label className="border-2 border-ink border-t-4 border-t-primary p-3 bg-white flex flex-col gap-1.5">
                <span className="text-xs font-black uppercase text-ink">
                  Mức 3 · Khá nhớ
                </span>
                <span className="text-[11px] text-slate">
                  Tăng dần khi trả lời đúng liên tiếp
                </span>
                <input
                  type="number"
                  min={1}
                  max={2880}
                  value={draft.level3Minutes}
                  onChange={(e) => updateField('level3Minutes', e.target.value)}
                  className="border-2 border-ink px-3 py-2 font-black text-base tabular-nums bg-canvas outline-none focus:bg-white"
                />
              </label>

              <label className="border-2 border-ink border-t-4 border-t-semantic-success p-3 bg-white flex flex-col gap-1.5">
                <span className="text-xs font-black uppercase text-ink">
                  Mức 4 · Đã thuộc (Khởi đầu)
                </span>
                <span className="text-[11px] text-slate">
                  Nhân 1.25x mỗi lần ôn đúng tiếp theo
                </span>
                <input
                  type="number"
                  min={1}
                  max={2880}
                  value={draft.level4StartMinutes}
                  onChange={(e) => updateField('level4StartMinutes', e.target.value)}
                  className="border-2 border-ink px-3 py-2 font-black text-base tabular-nums bg-canvas outline-none focus:bg-white"
                />
              </label>
            </div>

            <label className="border-2 border-ink p-3 bg-white flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-black uppercase text-ink block">
                  Giới hạn tối đa Mức 4 (phút)
                </span>
                <span className="text-[11px] text-slate">
                  Khoảng cách ôn Mức 4 sẽ không vượt quá mức trần này
                </span>
              </div>
              <input
                type="number"
                min={draft.level4StartMinutes}
                max={4320}
                value={draft.level4MaxMinutes}
                onChange={(e) => updateField('level4MaxMinutes', e.target.value)}
                className="w-28 border-2 border-ink px-3 py-2 font-black text-base tabular-nums bg-canvas outline-none focus:bg-white text-right shrink-0"
              />
            </label>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="border-2 border-ink bg-white px-5 py-3 text-sm font-bold uppercase hover:bg-surface-soft cursor-pointer min-h-[44px]"
            >
              Hủy
            </button>
            <button type="submit" className="btn-primary px-6 py-3 text-sm cursor-pointer min-h-[44px]">
              Lưu lịch ôn
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
