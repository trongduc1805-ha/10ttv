import React, { useEffect, useRef, useState } from 'react';
import { X, ExternalLink, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface PdfViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileUrl: string;
  title?: string;
}

export default function PdfViewerModal({
  isOpen,
  onClose,
  fileUrl,
  title = 'Xem Giáo Trình',
}: PdfViewerModalProps) {
  const [numPages, setNumPages] = useState<number>();
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [scale, setScale] = useState<number>(1.0);
  const [containerWidth, setContainerWidth] = useState<number>();
  const [isLoading, setIsLoading] = useState(true);

  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const el = wrapperRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (wrapperRef.current) {
        setContainerWidth(wrapperRef.current.getBoundingClientRect().width);
      }
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    window.addEventListener('resize', updateWidth);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, [isOpen]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleEsc);
      document.body.style.overflow = 'hidden';
      setPageNumber(1);
      setPageInput('1');
      setScale(1.0);
      setIsLoading(true);
    }
    return () => {
      window.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, fileUrl]);

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  function onDocumentLoadSuccess({ numPages: total }: { numPages: number }) {
    setNumPages(total);
    setIsLoading(false);
  }

  function goToPage(nextPage: number) {
    if (!numPages) return;
    const clamped = Math.max(1, Math.min(numPages, nextPage));
    setPageNumber(clamped);
  }

  function handlePageInputSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(pageNumber));
    }
  }

  function zoomIn() {
    setScale((prev) => Math.min(Number((prev + 0.2).toFixed(2)), 2.6));
  }

  function zoomOut() {
    setScale((prev) => Math.max(Number((prev - 0.2).toFixed(2)), 0.6));
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/70 backdrop-blur-xs p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        className="relative w-full h-full max-h-[95vh] max-w-6xl bg-white border-2 sm:border-4 border-ink shadow-[8px_8px_0px_#141D26] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b-2 sm:border-b-[3px] border-ink bg-white shrink-0 gap-3">
          <h2 className="heading-bauhaus text-lg sm:text-2xl text-ink truncate">{title}</h2>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 min-h-[40px] font-bold text-xs uppercase tracking-wider text-ink bg-canvas hover:bg-ink hover:text-white border-2 border-ink shadow-[2px_2px_0px_#141D26] transition-colors whitespace-nowrap"
            >
              <ExternalLink strokeWidth={2.5} className="w-4 h-4" />
              Mở tab mới
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 border-2 border-ink bg-white hover:bg-surface-soft flex items-center justify-center text-ink cursor-pointer transition-colors"
              aria-label="Đóng giáo trình"
              title="Đóng (Esc)"
            >
              <X strokeWidth={3} className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between px-3 sm:px-5 py-2.5 border-b-2 border-ink bg-surface-soft shrink-0 gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pageNumber <= 1}
              onClick={() => goToPage(pageNumber - 1)}
              className="w-10 h-10 border-2 border-ink bg-white flex items-center justify-center hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-[2px_2px_0px_#141D26] active:shadow-none"
              aria-label="Trang trước"
            >
              <ChevronLeft strokeWidth={3} className="w-5 h-5" />
            </button>

            <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const parsed = parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed)) {
                    goToPage(parsed);
                  } else {
                    setPageInput(String(pageNumber));
                  }
                }}
                aria-label="Số trang hiện tại"
                className="w-12 h-10 border-2 border-ink bg-white text-center text-sm font-black tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <span className="text-sm font-bold text-slate tabular-nums">
                / {numPages || '--'}
              </span>
            </form>

            <button
              type="button"
              disabled={!numPages || pageNumber >= numPages}
              onClick={() => goToPage(pageNumber + 1)}
              className="w-10 h-10 border-2 border-ink bg-white flex items-center justify-center hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-[2px_2px_0px_#141D26] active:shadow-none"
              aria-label="Trang sau"
            >
              <ChevronRight strokeWidth={3} className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sm:hidden inline-flex items-center justify-center w-10 h-10 border-2 border-ink bg-white text-ink hover:bg-canvas"
              aria-label="Mở PDF trong tab mới"
            >
              <ExternalLink strokeWidth={2.5} className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={zoomOut}
              disabled={scale <= 0.6}
              className="w-10 h-10 border-2 border-ink bg-white flex items-center justify-center hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Thu nhỏ"
              title="Thu nhỏ"
            >
              <ZoomOut strokeWidth={2.5} className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm font-black text-ink w-12 text-center select-none tabular-nums">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={zoomIn}
              disabled={scale >= 2.6}
              className="w-10 h-10 border-2 border-ink bg-white flex items-center justify-center hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Phóng to"
              title="Phóng to"
            >
              <ZoomIn strokeWidth={2.5} className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* PDF Body */}
        <div
          className="flex-1 w-full bg-canvas overflow-auto relative flex justify-center"
          ref={wrapperRef}
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="py-4 sm:py-6 px-2 sm:px-6 min-h-max flex flex-col items-center">
            <Document
              file={fileUrl}
              onLoadSuccess={onDocumentLoadSuccess}
              loading={
                <div className="flex flex-col items-center justify-center p-8 text-ink bg-white border-2 border-ink shadow-[4px_4px_0px_#141D26] mt-8">
                  <div className="w-10 h-10 border-4 border-ink/20 border-t-primary animate-spin mb-3" />
                  <p className="font-bold text-base">Đang tải tài liệu...</p>
                </div>
              }
              error={
                <div className="p-6 text-center text-ink bg-white border-2 border-semantic-error shadow-[4px_4px_0px_#141D26] max-w-sm mt-8">
                  <p className="font-black text-lg mb-2 text-semantic-error uppercase">
                    Không thể hiển thị PDF
                  </p>
                  <p className="text-sm text-slate mb-5">
                    Vui lòng thử mở tài liệu ở thẻ trình duyệt mới.
                  </p>
                  <a
                    href={fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary px-4 py-3 inline-flex items-center justify-center text-xs w-full"
                  >
                    Mở trong thẻ mới
                  </a>
                </div>
              }
              className="flex flex-col items-center"
            >
              {numPages && containerWidth && (
                <div className="shadow-[4px_4px_0px_#141D26] overflow-hidden bg-white border-2 border-ink relative">
                  <Page
                    pageNumber={pageNumber}
                    scale={scale}
                    width={Math.min(Math.max(containerWidth - 32, 260), 960)}
                    className="max-w-full"
                    renderTextLayer={true}
                    renderAnnotationLayer={true}
                    loading={
                      <div className="flex items-center justify-center w-full h-[520px] text-slate">
                        <div className="w-8 h-8 border-[3px] border-ink/20 border-t-primary animate-spin" />
                      </div>
                    }
                  />

                  {/* Touch zones on left/right edges for mobile paging */}
                  {pageNumber > 1 && (
                    <div
                      className="absolute top-0 bottom-0 left-0 w-1/5 z-10 cursor-pointer"
                      onClick={(e) => {
                        e.preventDefault();
                        goToPage(pageNumber - 1);
                      }}
                      title="Trang trước"
                    />
                  )}
                  {pageNumber < numPages && (
                    <div
                      className="absolute top-0 bottom-0 right-0 w-1/5 z-10 cursor-pointer"
                      onClick={(e) => {
                        e.preventDefault();
                        goToPage(pageNumber + 1);
                      }}
                      title="Trang sau"
                    />
                  )}
                </div>
              )}
            </Document>

            {!isLoading && numPages && (
              <p className="mt-4 text-xs font-bold text-slate sm:hidden pb-4 text-center">
                Chạm mép trái/phải trang tài liệu để chuyển trang
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
