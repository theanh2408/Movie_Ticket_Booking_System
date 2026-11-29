import { createContext, useContext } from 'react';

export const AdminMockContext = createContext(null);

export function useAdminMock() {
  const ctx = useContext(AdminMockContext);
  if (!ctx) {
    throw new Error('useAdminMock must be used within AdminMockProvider');
  }
  return ctx;
}
