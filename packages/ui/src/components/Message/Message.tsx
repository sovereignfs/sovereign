import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import styles from './Message.module.css';

export type MessageSender = 'user' | 'assistant' | 'tool';

export interface MessageProps {
  /** Matches the three roles Sovereign Harness stores per RFC 0040:
   * user, assistant, and tool messages. Named `sender`, not `role`, to
   * avoid colliding with the ARIA `role` attribute in JSX tooling. */
  sender: MessageSender;
  children?: ReactNode;
  /** Shows a "thinking" indicator instead of children — before the first
   * token of a streaming response arrives. Once content starts streaming
   * in, pass it as children and stop passing `pending`. */
  pending?: boolean;
  /** Rendered in a small row below the bubble — e.g. "Forget this" (RFC
   * 0040's per-message memory action), "Copy", "Regenerate". */
  actions?: ReactNode;
  className?: string;
}

const bubbles: Record<MessageSender, string> = {
  user: 'ui:rounded-xl ui:rounded-br-sm ui:bg-primary ui:text-sm ui:text-primary-foreground',
  assistant:
    'ui:rounded-xl ui:rounded-bl-sm ui:border ui:border-border ui:bg-card ui:text-sm ui:text-card-foreground',
  tool: 'ui:rounded-xl ui:rounded-bl-sm ui:bg-muted ui:font-mono ui:text-xs ui:text-muted-foreground',
};

/** Message — a single chat turn. Content is caller-controlled `ReactNode`
 * (markdown rendering, if any, is the consumer's choice, not baked in here). */
export function Message({ sender, children, pending, actions, className }: MessageProps) {
  return (
    <div
      data-slot="message"
      data-sender={sender}
      className={cn(
        'ui:flex ui:max-w-[80%] ui:flex-col',
        sender === 'user' ? 'ui:items-end ui:self-end' : 'ui:items-start ui:self-start',
        className,
      )}
    >
      <div
        className={cn(
          bubbles[sender],
          'ui:px-3 ui:py-2 ui:leading-[1.5] ui:whitespace-pre-wrap ui:[overflow-wrap:anywhere]',
        )}
      >
        {pending ? (
          <span
            role="status"
            aria-label="Thinking"
            className="ui:inline-flex ui:items-center ui:gap-1 ui:py-1"
          >
            <span className={styles.dot} />
            <span className={styles.dot} />
            <span className={styles.dot} />
          </span>
        ) : (
          children
        )}
      </div>
      {/* It wraps: on a phone several actions and who answered are wider than the message. */}
      {actions && !pending && (
        <div className="ui:mt-1 ui:flex ui:flex-wrap ui:items-center ui:gap-2 ui:text-caption ui:text-muted-foreground">
          {actions}
        </div>
      )}
    </div>
  );
}
