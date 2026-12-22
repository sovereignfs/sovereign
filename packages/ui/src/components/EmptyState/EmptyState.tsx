import type { ReactNode } from 'react';
import { Icon } from '../Icon/Icon';
import type { IconName } from '../Icon/Icon';
import { cn } from '../../lib/cn';

export interface EmptyStateProps {
  icon?: IconName;
  heading: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/** EmptyState — what a list or a page shows when it has nothing yet. From shadcn/ui's `empty`. */
export function EmptyState({ icon, heading, description, action, className }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'ui:flex ui:flex-col ui:items-center ui:justify-center ui:gap-3 ui:px-6 ui:py-12 ui:text-center',
        className,
      )}
    >
      {icon && (
        <span className="ui:flex ui:items-center ui:justify-center ui:size-10 ui:rounded-lg ui:bg-primary/5 ui:text-muted-foreground">
          <Icon name={icon} size="md" aria-hidden={true} />
        </span>
      )}
      <h2 className="ui:m-0 ui:text-base ui:font-semibold ui:text-foreground">{heading}</h2>
      {description && (
        <p className="ui:m-0 ui:max-w-[36ch] ui:text-sm ui:text-muted-foreground">{description}</p>
      )}
      {action && <div className="ui:mt-2">{action}</div>}
    </div>
  );
}
