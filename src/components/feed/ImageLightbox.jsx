import { useEffect, useRef, useState, useCallback } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * ImageLightbox — Native <dialog> modal for full-screen uncropped image viewing,
 * interactive zoom (1x–3x), drag-to-pan when zoomed, and multi-image navigation.
 */
export const ImageLightbox = ({
  images = [],
  initialIndex = 0,
  title = 'Image preview',
  onClose,
}) => {
  const dialogRef = useRef(null);
  const items = (Array.isArray(images) ? images : []).filter((img) => Boolean(img?.url || typeof img === 'string'));
  const normalized = items.map((img, i) =>
    typeof img === 'string' ? { url: img, alt: `${title} ${i + 1}` } : { url: img.url, alt: img.alt || `${title} ${i + 1}` }
  );

  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, normalized.length - 1))
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOriginRef = useRef({ x: 0, y: 0, panX: 0, panY: 0, moved: false });

  const total = normalized.length;
  const current = normalized[index];

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(2))));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => {
      const next = Math.max(1, Number((z - 0.5).toFixed(2)));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const goPrev = useCallback(() => {
    resetZoom();
    setIndex((i) => (i > 0 ? i - 1 : i));
  }, [resetZoom]);

  const goNext = useCallback(() => {
    resetZoom();
    setIndex((i) => (i < total - 1 ? i + 1 : i));
  }, [total, resetZoom]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    const handleClose = () => onClose?.();
    dialog.addEventListener('close', handleClose);

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      dialog.removeEventListener('close', handleClose);
      window.removeEventListener('keydown', handleKeyDown);
      if (dialog.open) dialog.close();
    };
  }, [onClose, goPrev, goNext, handleZoomIn, handleZoomOut, resetZoom]);

  if (!current) return null;

  const handleWheel = (e) => {
    e.preventDefault();
    if (e.deltaY < 0) handleZoomIn();
    else handleZoomOut();
  };

  const handlePointerDown = (e) => {
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragging || zoom <= 1) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragOriginRef.current.moved = true;
    }
    setPan({
      x: dragOriginRef.current.panX + dx,
      y: dragOriginRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleImageClick = (e) => {
    e.stopPropagation();
    if (dragOriginRef.current.moved) {
      dragOriginRef.current.moved = false;
      return;
    }
    if (zoom === 1) {
      setZoom(2);
    } else {
      resetZoom();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="lightbox-title"
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          dialogRef.current?.close();
        }
      }}
      className="m-auto w-screen h-screen max-w-none max-h-none bg-black/92 text-white p-0 border-0 backdrop:bg-black/85"
    >
      <div className="w-full h-full flex flex-col justify-between select-none">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-black/50 backdrop-blur-md border-b border-white/10 z-20">
          <div className="min-w-0 flex items-center gap-2.5">
            <h1 id="lightbox-title" className="text-xs sm:text-sm font-semibold text-white truncate">
              {title}
            </h1>
            {total > 1 && (
              <span className="px-2 py-0.5 rounded-md bg-white/15 font-mono tabular-nums text-[11px] font-medium shrink-0">
                {index + 1} / {total}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <span className="text-xs font-mono tabular-nums font-medium px-2 min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= 3}
              aria-label="Zoom in"
              className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" strokeWidth={1.5} />
            </button>
            {zoom > 1 && (
              <button
                type="button"
                onClick={resetZoom}
                aria-label="Reset zoom"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close full view"
              className="ml-1 w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Center Full-View Zoomable Stage */}
        <div
          className="relative flex-1 flex items-center justify-center overflow-hidden p-3 sm:p-6"
          onWheel={handleWheel}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              dialogRef.current?.close();
            }
          }}
        >
          <img
            src={current.url}
            alt={current.alt}
            onClick={handleImageClick}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            draggable={false}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transition: dragging ? 'none' : 'transform 200ms ease-out',
            }}
            className={`max-w-full max-h-full object-contain rounded-lg shadow-2xl touch-none ${
              zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
          />

          {total > 1 && index > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Previous image"
              className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg bg-black/60 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={1.5} />
            </button>
          )}

          {total > 1 && index < total - 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Next image"
              className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg bg-black/60 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronRight className="w-5 h-5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {/* Bottom Hint */}
        <div className="px-4 py-2 text-center text-[11px] text-white/70 bg-black/40 border-t border-white/10">
          Click image or use +/- / scroll wheel to zoom · Drag when zoomed · Esc or click outside to close
        </div>
      </div>
    </dialog>
  );
};

export default ImageLightbox;
