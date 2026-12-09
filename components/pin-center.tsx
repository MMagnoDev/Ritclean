'use client';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { hasPermission, type AuthUser } from '../lib/auth';

type Scope = 'move' | 'files' | 'clients';
type Grant = { name: string; expires_at: number };

const Context = createContext<{ permissions: Partial<Record<Scope, Grant>>; enable: (s: Scope) => void }>({
  permissions: {},
  enable: () => {},
});

export const usePermissions = () => useContext(Context);

export function PinCenter({ children, user }: { children: ReactNode; user?: AuthUser | null }) {
  const value = useMemo(() => {
    const permissions: Partial<Record<Scope, Grant>> = {};
    if (user?.active) {
      const grant = { name: user.name, expires_at: Number.MAX_SAFE_INTEGER };
      if (hasPermission(user, 'can_move') || hasPermission(user, 'can_edit')) permissions.move = grant;
      if (hasPermission(user, 'can_delete') || hasPermission(user, 'can_edit')) permissions.files = grant;
      if (hasPermission(user, 'can_manage_clients') || hasPermission(user, 'can_edit')) permissions.clients = grant;
    }
    return { permissions, enable: () => {} };
  }, [user]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
