import { useState, useEffect } from 'react';

export const useDebounce = (value, delay = 550) => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const effectiveDelay = value === '' ? 0 : delay;
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, effectiveDelay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
};

export default useDebounce;
