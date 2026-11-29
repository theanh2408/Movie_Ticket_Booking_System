import { createContext, useContext } from 'react';

export const CinemaContext = createContext(null);

export const useCinema = () => {
  const ctx = useContext(CinemaContext);
  if (!ctx) {
    throw new Error('useCinema phải được sử dụng bên trong CinemaProvider.');
  }
  return ctx;
};
