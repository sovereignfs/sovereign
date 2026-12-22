'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/cn';
import { focusRing } from '../../lib/focus';
import { Button } from '../Button/Button';
import { Icon, type IconName } from '../Icon/Icon';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  /** `'info'` | `'success'` | `'warning'` | `'error'` | `'security'` | `'announcement'` */
  category?: string;
  /** How long it stays, in ms: 5000 by default, 8000 with an `action`. `0` keeps it until it is dismissed. */
  duration?: number;
  /** One thing to do about it, such as `Undo`. It dismisses the toast. A toast goes, so offer it somewhere that stays too. */
  action?: { label: string; onClick: () => void };
  exiting?: boolean;
}

export interface ToastContextValue {
  /** Show a toast notification. Returns the generated toast id. */
  show(item: Omit<ToastItem, 'id'>): string;
  /** Dismiss a toast by id. */
  dismiss(id: string): void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/** Consume the toast context to imperatively show toasts from any client component. */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast() must be used inside <ToastProvider>');
  return ctx;
}

/** A little longer than the way out takes. */
const EXIT_MS = 220;

/**
 * ToastProvider — once, around the app: what `useToast` shows is drawn here, at the top right of a wide screen and over the footer of a
 * phone, where a header may or may not be. The time a toast has stands still while the pointer or focus is on any of them. Look from
 * shadcn/ui's `sonner`; the queue is ours, since every page has it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const regionRef = useRef<HTMLOListElement>(null);
  const seedId = useId();
  const counter = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((all) => all.map((toast) => (toast.id === id ? { ...toast, exiting: true } : toast)));
    setTimeout(() => setToasts((all) => all.filter((toast) => toast.id !== id)), EXIT_MS);
  }, []);

  const show = useCallback(
    (item: Omit<ToastItem, 'id'>): string => {
      const id = `${seedId}-${++counter.current}`;
      setToasts((all) => [...all, { ...item, id }]);
      return id;
    },
    [seedId],
  );

  // One that goes from under the pointer, or with the focus, says nothing of either leaving.
  useEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    setHovered(region.matches(':hover'));
    setFocused(region.contains(document.activeElement));
  }, [toasts.length]);

  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ol
        ref={regionRef}
        data-slot="toast-region"
        className={cn(
          'ui:pointer-events-none ui:fixed ui:top-4 ui:right-4 ui:z-[200] ui:m-0 ui:flex ui:w-[22rem] ui:max-w-[calc(100vw-var(--sv-space-8))] ui:list-none ui:flex-col ui:gap-2 ui:p-0',
          'ui:phone:top-auto ui:phone:left-4 ui:phone:w-auto ui:phone:items-center',
          'ui:phone:bottom-[calc(var(--sv-shell-footer-height,0px)+env(safe-area-inset-bottom,0px)+var(--sv-space-4))]',
        )}
        aria-label="Notifications"
        aria-live="polite"
        aria-atomic="false"
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} {...toast} held={hovered || focused} onDismiss={dismiss} />
        ))}
      </ol>
    </ToastContext.Provider>
  );
}

const DANGER = { icon: 'alert-triangle', color: 'ui:text-destructive' } as const;
const NEWS = { icon: 'info', color: 'ui:text-foreground' } as const;
const CATEGORIES: Record<string, { icon: IconName; color: string }> = {
  info: NEWS,
  announcement: NEWS,
  success: { icon: 'check', color: 'ui:text-success' },
  warning: { icon: 'alert-triangle', color: 'ui:text-warning' },
  error: DANGER,
  security: DANGER,
};

function Toast({
  id,
  title,
  message,
  category = 'info',
  action,
  duration = action ? 8000 : 5000,
  exiting = false,
  held,
  onDismiss,
}: ToastItem & { held: boolean; onDismiss(id: string): void }) {
  const { icon, color } = CATEGORIES[category] ?? NEWS;
  const left = useRef(duration);

  useEffect(() => {
    if (left.current <= 0 || held || exiting) return;
    const from = Date.now();
    const timer = setTimeout(() => onDismiss(id), left.current);
    return () => {
      clearTimeout(timer);
      // Never to nothing, which would keep it.
      left.current = Math.max(1, left.current - (Date.now() - from));
    };
  }, [held, exiting, id, onDismiss]);

  return (
    <li
      role="status"
      data-slot="toast"
      data-category={category}
      data-exiting={exiting || undefined}
      className={cn(
        'ui:pointer-events-auto ui:flex ui:w-full ui:items-start ui:gap-2 ui:rounded-lg ui:border ui:border-border ui:bg-popover ui:p-3 ui:text-popover-foreground ui:[box-shadow:var(--sv-shadow-overlay)] ui:phone:max-w-[22rem]',
        'ui:font-sans ui:text-sm ui:leading-[1.4] ui:transition-[opacity,transform]',
        'ui:starting:opacity-0 ui:starting:[transform:translateY(-8px)] ui:phone:starting:[transform:translateY(8px)]',
        'ui:data-exiting:opacity-0 ui:data-exiting:[transform:translateY(-8px)] ui:phone:data-exiting:[transform:translateY(8px)]',
      )}
    >
      <span className={cn('ui:flex ui:h-5 ui:shrink-0 ui:items-center', color)} aria-hidden="true">
        <Icon name={icon} size="sm" aria-hidden />
      </span>
      <div className="ui:min-w-0 ui:flex-1 ui:[overflow-wrap:anywhere]">
        <div className="ui:font-medium">{title}</div>
        {message && <div className="ui:text-muted-foreground">{message}</div>}
        {action && (
          <Button
            size="sm"
            variant="secondary"
            className="ui:mt-2"
            onClick={() => {
              onDismiss(id);
              action.onClick();
            }}
          >
            {action.label}
          </Button>
        )}
      </div>
      <button
        type="button"
        className={cn(
          'ui:-m-1 ui:inline-flex ui:size-7 ui:shrink-0 ui:items-center ui:justify-center ui:rounded-sm ui:bg-transparent ui:text-muted-foreground ui:cursor-pointer ui:hover:bg-muted ui:hover:text-foreground',
          focusRing,
        )}
        aria-label="Dismiss notification"
        onClick={() => onDismiss(id)}
      >
        <Icon name="x" size="sm" aria-hidden />
      </button>
    </li>
  );
}
