'use client';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

type Scope = 'move' | 'files' | 'clients';
type Grant = { name: string; expires_at: number };

const Context = createContext<{ permissions: Partial<Record<Scope, Grant>>; enable: (s: Scope) => void }>({
  permissions: {},
  enable: () => {},
});

export const usePermissions = () => useContext(Context);

export function PinCenter({ children }: { children: ReactNode }) {
  const value = useMemo(() => ({ permissions: {}, enable: () => {} }), []);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
