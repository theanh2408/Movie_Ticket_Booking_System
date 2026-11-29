import { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { resolveTrailerMedia } from '../utils/mediaUrl';

/**
 * Modal xem Trailer dùng chung cho MovieDetail và Showtime.
 * Hỗ trợ cả link YouTube (iframe 16:9) và file video trực tiếp (.mp4, /uploads/trailersURL/...).
 * Đóng modal khi bấm nút X, click ra ngoài vùng video, hoặc nhấn phím Esc.
 */
export const TrailerModal = ({ isOpen, trailerUrl, title = '', onClose }) => {
  const trailerMedia = useMemo(
    () => resolveTrailerMedia(trailerUrl),
    [trailerUrl]
  );

  useEffect(() => {
    if (!isOpen || !trailerMedia) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, trailerMedia, onClose]);

  if (!isOpen || !trailerMedia) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title ? `Trailer ${title}` : 'Xem trailer'}
      onClick={() => onClose?.()}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl aspect-video bg-black rounded-2xl overflow-hidden shadow-modal border border-white/15 animate-modal-scale"
      >
        <button
          type="button"
          onClick={() => onClose?.()}
          aria-label="Đóng trailer"
          className="absolute top-3 right-3 z-10 size-10 rounded-full bg-black/75 text-white border border-white/15 flex items-center justify-center hover:bg-[#005198] hover:border-[#005198] transition-colors cursor-pointer"
        >
          <X className="size-5" />
        </button>

        {trailerMedia.type === 'video' ? (
          <video
            key={trailerMedia.src}
            src={trailerMedia.src}
            controls
            autoPlay
            playsInline
            className="w-full h-full bg-black"
          />
        ) : (
          <iframe
            key={trailerMedia.src}
            src={trailerMedia.src}
            title={title ? `${title} Trailer` : 'Movie Trailer'}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>
    </div>
  );
};

export default TrailerModal;
