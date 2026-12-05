import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className="border-2 border-ink bg-white px-3 min-h-[40px] flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-ink hover:bg-primary hover:text-white transition-colors shadow-[2px_2px_0px_#141D26] cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" strokeWidth={2.5} />
        Cài đặt App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="border-2 border-ink bg-white px-3 min-h-[40px] text-xs font-black uppercase tracking-wider text-ink hover:bg-primary hover:text-white transition-colors shadow-[2px_2px_0px_#141D26] cursor-pointer whitespace-nowrap shrink-0"
        >
          Thêm vào iPhone
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="bg-white border-4 border-ink shadow-[8px_8px_0px_#141D26] max-w-sm w-full p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-ink">
                <h3 className="heading-bauhaus text-lg text-ink">CÀI ĐẶT TRÊN IPHONE</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Đóng"
                  className="w-9 h-9 border-2 border-ink flex items-center justify-center hover:bg-ink hover:text-white cursor-pointer"
                >
                  <X strokeWidth={3} className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm font-medium text-ink space-y-2 list-decimal list-inside">
                <li>Nhấn biểu tượng <strong>Chia sẻ</strong> (Share) trên thanh công cụ Safari.</li>
                <li>Cuộn xuống và chọn <strong>Thêm vào Màn hình chính</strong>.</li>
                <li>Mở ứng dụng từ màn hình chính để dùng chế độ âm thanh toàn màn hình.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="btn-primary w-full py-3 mt-5 text-sm cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 border-2 border-ink bg-primary-yellow px-3 py-2 text-xs font-black uppercase tracking-wide text-ink shadow-[4px_4px_0px_#141D26]">
      Ngoại tuyến · Đang dùng dữ liệu &amp; giọng đọc trình duyệt
    </div>
  );
}
