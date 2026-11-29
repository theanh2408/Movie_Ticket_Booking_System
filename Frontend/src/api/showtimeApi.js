import axiosClient from '../services/axiosClient';

const showtimeApi = {
  getShowtimes: (params) => axiosClient.get('/showtimes', { params }),
  getShowtimeDetail: (showtimeId) => axiosClient.get(`/showtimes/${showtimeId}`),
  getShowtimeSeats: async (showtimeId, options = {}) => {
    const { signal, etag, withMeta = false } = options || {};
    const headers = {};
    if (etag) {
      headers['If-None-Match'] = etag;
    }

    if (!withMeta) {
      return axiosClient.get(`/showtimes/${showtimeId}/seats`, {
        signal,
        headers,
      });
    }

    const response = await axiosClient.get(`/showtimes/${showtimeId}/seats`, {
      signal,
      headers,
      returnFullResponse: true,
      validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
    });

    const nextEtag = response.headers?.etag || response.headers?.ETag || etag || null;

    if (response.status === 304) {
      return {
        notModified: true,
        etag: nextEtag,
        data: null,
      };
    }

    return {
      ...(response.data || {}),
      notModified: false,
      etag: nextEtag,
    };
  },
};

export default showtimeApi;
