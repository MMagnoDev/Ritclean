'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { CheckCheck, X } from 'lucide-react';
import { initials, pageTone, STATUS, type Command, type Person, type Status, type Workspace } from '../lib/model';
import type { MonthlySpotlight } from '../lib/performance';
import type { Access } from './leadership';

export type DashboardData = { workspace: Workspace; version: number; access?: Access; spotlight?: MonthlySpotlight };
export type View =
  | 'journey-report'
  | 'alerts'
  | 'new-clients'
  | 'commercial'
  | 'transition'
  | 'payments'
  | 'analysis'
  | 'trash'
  | 'admin'
  | 'security'
  | 'intake'
  | 'deliveries'
  | 'overview'
  | 'week'
  | 'projects'
  | 'metrics'
  | 'team'
  | 'settings';
export type Mutate = (c: Command, message?: string) => Promise<boolean>;

export function shortDate(key: string) {
  return new Date(key + 'T12:00:00Z').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' }).replace('.', '');
}

export function displayDate(key: string) {
  return new Date(key + 'T12:00:00Z').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

export function Avatar({ person, small = false }: { person: Person; small?: boolean }) {
  return (
    <span className={'avatar' + (small ? ' small' : '')} style={{ background: person.color }} title={person.name}>
      {initials(person.name)}
    </span>
  );
}

export function Badge({ status }: { status: Status }) {
  return (
    <span className={'badge ' + status}>
      <i />
      {STATUS[status]}
    </span>
  );
}

export function PageBadge({ page }: { page: string }) {
  return (
    <span className={'page-badge page-' + pageTone(page)}>
      <i />
      {page}
    </span>
  );
}

export function Empty({
  text = 'Nenhuma atividade por aqui.',
  sub = 'Novas entregas aparecerão neste espaço.',
}: {
  text?: string;
  sub?: string;
}) {
  return (
    <div className="empty">
      <CheckCheck size={25} />
      <strong>{text}</strong>
      <span>{sub}</span>
    </div>
  );
}

export function Modal({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => ref.current?.querySelector<HTMLElement>('input,select,textarea,button')?.focus(), 50);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab') {
        const a = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            'a[href],summary,button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]',
          ) || [],
        );
        if (a.length) {
          if (e.shiftKey && document.activeElement === a[0]) {
            e.preventDefault();
            a[a.length - 1].focus();
          } else if (!e.shiftKey && document.activeElement === a[a.length - 1]) {
            e.preventDefault();
            a[0].focus();
          }
        }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = old;
      document.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, []);

  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={'modal' + (wide ? ' wide' : '')}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" aria-label="Fechar janela" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
