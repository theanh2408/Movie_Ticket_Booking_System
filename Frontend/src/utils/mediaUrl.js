/**
 * Tiện ích chuẩn hóa đường dẫn media (poster, trailer) từ URL ngoài hoặc đường dẫn nội bộ backend (/uploads/...)
 */

const DEFAULT_API_BASE_URL = 'http://localhost:5231/api';

/**
 * Lấy origin của backend (VD: http://localhost:5231) từ biến môi trường API base URL
 */
export function getBackendOrigin() {
  const rawApiBase =
    import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;
  return String(rawApiBase)
    .trim()
    .replace(/\/api\/?$/i, '')
    .replace(/\/+$/, '');
}

/**
 * Chuẩn hóa URL ảnh/video:
 * - Giữ nguyên URL tuyệt đối (http://, https://, data:, blob:, //...)
 * - Nối origin backend với đường dẫn nội bộ (VD: /uploads/postersURL/Poster_5.jpg)
 */
export function resolveMediaUrl(rawUrl) {
  if (!rawUrl) return '';
  const url = String(rawUrl).trim();
  if (!url) return '';

  if (/^(https?:\/\/|data:|blob:|\/\/)/i.test(url)) {
    return url;
  }

  const normalizedPath = url.startsWith('/') ? url : `/${url}`;
  const origin = getBackendOrigin();
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
}

/**
 * Trích xuất YouTube videoId từ mọi dạng URL YouTube phổ biến
 */
export function extractYouTubeVideoId(rawUrl) {
  if (!rawUrl) return '';
  const url = String(rawUrl).trim();
  if (!url) return '';

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      return parsed.pathname.split('/').filter(Boolean)[0] || '';
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        return parsed.searchParams.get('v') || '';
      }
      if (parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        return parsed.pathname.split('/shorts/')[1]?.split('/')[0] || '';
      }
    }
  } catch {
    return '';
  }

  return '';
}

/**
 * Phân loại nguồn trailer để phát đúng bằng <iframe> (YouTube/embed) hoặc <video> (file video trực tiếp)
 * Trả về null nếu không có trailer hợp lệ.
 */
export function resolveTrailerMedia(rawUrl) {
  if (!rawUrl) return null;
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return null;

  // 1. Link YouTube -> URL embed tự phát
  const youtubeId = extractYouTubeVideoId(trimmed);
  if (youtubeId) {
    return {
      type: 'youtube',
      src: `https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`,
    };
  }

  // 2. File video trực tiếp (.mp4, .webm, .ogg, .mov, .m4v) hoặc đường dẫn nội bộ /uploads/
  const pathWithoutQuery = trimmed.split(/[?#]/)[0].toLowerCase();
  const isVideoExtension = /\.(mp4|webm|ogg|mov|m4v)$/.test(pathWithoutQuery);
  const isInternalPath = !/^(https?:\/\/|\/\/)/i.test(trimmed);

  if (isVideoExtension || isInternalPath) {
    return {
      type: 'video',
      src: resolveMediaUrl(trimmed),
    };
  }

  // 3. Fallback cho các URL nhúng khác
  return {
    type: 'iframe',
    src: trimmed,
  };
}
