import axiosClient from '../services/axiosClient';

const movieApi = {
  getMovies: (params, config = {}) =>
    axiosClient.get('/movies', { ...config, params, signal: config.signal }),
  getMovieById: (movieId, config = {}) =>
    axiosClient.get(`/movies/${movieId}`, config),
  getGenres: (config = {}) => axiosClient.get('/genres', config),
};

export default movieApi;
