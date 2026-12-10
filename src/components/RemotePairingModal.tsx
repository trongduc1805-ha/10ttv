import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, RefreshCw, Smartphone, X, Wifi, ArrowRight } from 'lucide-react';
import { buildRemoteJoinUrl, RemotePresence } from '../utils/remoteBridge';

interface RemotePairingModalProps {
  isOpen: boolean;
  roomId: string;
  presence: RemotePresence;
  onRegenerateCode: () => void;
  onSwitchToRemote: (targetRoomId: string) => void;
  onClose: () => void;
}

export default function RemotePairingModal({
  isOpen,
  roomId,
  presence,
  onRegenerateCode,
  onSwitchToRemote,
  onClose,
}: RemotePairingModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [manualCode, setManualCode] = useState('');

  const joinUrl = buildRemoteJoinUrl(roomId, presence.transport);
  const transportLabel =
    presence.transport === 'cloud-mqtt'
      ? 'Cloud Relay (Vercel / Internet)'
      : presence.transport === 'cloud-https'
        ? 'Port 443 Dự phòng'
        : presence.transport === 'local-ws'
          ? 'Máy chủ trực tiếp'
          : 'Đang dò kết nối';

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: '#141D26',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, joinUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleJoinAsRemote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) return;
    onSwitchToRemote(cleaned);
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white border-4 border-ink shadow-[8px_8px_0px_#141D26] w-full max-w-lg p-4 sm:p-6 space-y-4 my-auto">
        <div className="flex items-start justify-between gap-3 border-b-2 border-ink pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-primary text-white border-2 border-ink flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" strokeWidth={2.5} />
            </div>
            <div>
              <h3 className="heading-bauhaus text-lg sm:text-xl text-ink leading-tight">
                BIẾN ĐIỆN THOẠI THÀNH REMOTE
              </h3>
              <p className="text-xs font-medium text-slate mt-0.5">
                Hiển thị 4 nút A / B / C / D to, đọc đáp án &amp; chọn mức SRS từ điện thoại
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 border-2 border-ink bg-canvas hover:bg-surface-soft flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={2.5} />
          </button>
        </div>

        {/* Live Connection Status */}
        <div
          className={`border-2 border-ink p-3 flex items-center justify-between gap-2 ${
            presence.remoteCount > 0 ? 'bg-semantic-success/15' : 'bg-primary-yellow/20'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-ink">
              <Wifi className="w-4 h-4 shrink-0" strokeWidth={2.5} />
              <span>
                {!presence.connected
                  ? 'Đang kết nối kênh đồng bộ...'
                  : presence.remoteCount > 0
                    ? `Đã ghép nối ${presence.remoteCount} điện thoại điều khiển`
                    : 'Sẵn sàng · Quét mã QR hoặc nhập mã phòng'}
              </span>
            </div>
            <p className="text-[11px] font-bold text-slate mt-0.5 pl-6">
              Kênh: {transportLabel}
            </p>
          </div>
          <span className="border-2 border-ink bg-white px-2 py-0.5 text-xs font-black tabular-nums shrink-0">
            {presence.remoteCount}
          </span>
        </div>

        {/* QR Code & PIN */}
        <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-4 items-center bg-canvas border-2 border-ink p-3.5 sm:p-4">
          <div className="flex items-center justify-center bg-white border-2 border-ink p-2 mx-auto w-[164px] h-[164px]">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Mã QR kết nối phòng ${roomId}`}
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="text-xs font-bold text-slate">Đang tạo mã QR...</span>
            )}
          </div>

          <div className="space-y-3 min-w-0">
            <div>
              <span className="block text-[11px] font-black uppercase tracking-wider text-slate">
                Mã phòng ghép nối
              </span>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-mono text-2xl sm:text-3xl font-black tracking-[0.18em] text-ink bg-white border-2 border-ink px-3 py-1 select-all">
                  {roomId}
                </span>
                <button
                  type="button"
                  onClick={onRegenerateCode}
                  title="Tạo mã mới"
                  className="w-10 h-10 border-2 border-ink bg-white hover:bg-surface-soft flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" strokeWidth={2.5} />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="w-full border-2 border-ink bg-white hover:bg-surface-soft px-3 min-h-[40px] text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-semantic-success" strokeWidth={3} />
                    Đã sao chép link Remote
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" strokeWidth={2.5} />
                    Sao chép link mở trên điện thoại
                  </>
                )}
              </button>
              <p className="text-[11px] font-medium text-slate leading-relaxed">
                Tự động đồng bộ qua Cloud Relay trên Vercel &amp; Wi-Fi quán cafe. Nếu Wi-Fi chặn cổng, bạn vẫn có thể bật <strong>4G</strong> trên điện thoại hoặc cắm cáp bật <strong>Chia sẻ mạng USB</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Manual join form (for when this device itself is the phone!) */}
        <form onSubmit={handleJoinAsRemote} className="border-t-2 border-ink/20 pt-3 space-y-2">
          <label
            htmlFor="remote-code-input"
            className="block text-xs font-black uppercase tracking-wide text-ink"
          >
            Bạn đang mở web này trên điện thoại? Nhập mã phòng trên máy tính:
          </label>
          <div className="flex items-center gap-2">
            <input
              id="remote-code-input"
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              placeholder="Ví dụ: A7K9P2"
              maxLength={8}
              className="flex-1 min-h-[42px] px-3 border-2 border-ink bg-white font-mono text-sm font-black tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button
              type="submit"
              disabled={manualCode.trim().length < 4}
              className="btn-primary px-4 min-h-[42px] text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Vào Remote
              <ArrowRight className="w-4 h-4" strokeWidth={3} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
