'use client';

import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from 'react';
import {
  claimEscape,
  GiveFocusBack,
  useOverlayPortalTarget,
  useOverlayStack,
} from '../../overlay-shell';
import { ItemContent, type MenuEntry, type MenuItem } from './entries';
import { menuItemClass, menuLabelClass, menuSeparatorClass } from './look';

function FloatingItem({ entry, choose }: { entry: MenuItem; choose: () => void }) {
  const className = menuItemClass(entry.destructive);
  const content = <ItemContent entry={entry} />;
  if (entry.href) {
    return (
      <MenuPrimitive.LinkItem href={entry.href} className={className} onClick={choose}>
        {content}
      </MenuPrimitive.LinkItem>
    );
  }
  const common = {
    className,
    disabled: entry.disabled ?? false,
    closeOnClick: false,
    onClick: choose,
  };
  // One of a set, whose state the caller holds: a checkbox item takes `checked` from it, where a radio item would want a group and a value.
  return entry.checked === undefined ? (
    <MenuPrimitive.Item {...common}>{content}</MenuPrimitive.Item>
  ) : (
    <MenuPrimitive.CheckboxItem {...common} role="menuitemradio" checked={entry.checked}>
      {content}
    </MenuPrimitive.CheckboxItem>
  );
}

/** Opened from the keyboard, the menu starts on its first item; otherwise focus is on the menu itself. */
function StartOnFirstItem({ popupRef }: { popupRef: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    if (!document.activeElement?.matches(':focus-visible')) return;
    popupRef.current
      ?.querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')
      ?.focus();
  }, [popupRef]);
  return null;
}

export interface MenuPanelProps {
  items: MenuEntry[];
  /** Closes the menu, then does what the item is for. */
  choose: (entry: MenuItem) => void;
  /** Where focus goes when the menu closes. */
  opener: () => HTMLElement | null;
  /** What it is placed beside. Without it, the trigger Base UI knows of. */
  anchor?: ComponentProps<typeof MenuPrimitive.Positioner>['anchor'];
  align: 'left' | 'right';
  width: number | 'trigger';
  'aria-label': string;
  /** Words over the items, such as whose account it is. They are the menu's description. */
  header?: ReactNode;
  /** Whether it starts on the first item by itself when the keyboard opened it. A menu bar's does without this. */
  startOnFirstItem?: boolean;
}

/** The panel of a floating menu with its items, inside a `Menu.Root` of Base UI's. From shadcn/ui's `dropdown-menu`. */
export function MenuPanel({
  items,
  choose,
  opener,
  anchor,
  align,
  width,
  'aria-label': ariaLabel,
  header,
  startOnFirstItem = true,
}: MenuPanelProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const portalTarget = useOverlayPortalTarget();
  const headerId = useId();
  return (
    <MenuPrimitive.Portal container={portalTarget}>
      <MenuPrimitive.Positioner
        anchor={anchor}
        align={align === 'left' ? 'start' : 'end'}
        sideOffset={4}
        collisionPadding={8}
        className="ui:z-[120] ui:outline-none"
      >
        <MenuPrimitive.Popup
          ref={popupRef}
          data-slot="menu"
          aria-label={ariaLabel}
          aria-describedby={header ? headerId : undefined}
          // `GiveFocusBack` does.
          finalFocus={false}
          className={
            'ui:max-h-[var(--available-height)] ui:max-w-[var(--available-width)] ui:overflow-y-auto ui:overscroll-contain ui:p-1 ' +
            'ui:rounded-xl ui:border ui:border-border ui:bg-popover ui:text-popover-foreground ui:[box-shadow:var(--sv-shadow-popover)] ' +
            'ui:origin-[var(--transform-origin)] ui:outline-none ui:transition-[opacity,scale] ' +
            'ui:data-starting-style:opacity-0 ui:data-starting-style:scale-95 ui:data-ending-style:opacity-0 ui:data-ending-style:scale-95'
          }
          style={{ width: width === 'trigger' ? 'var(--anchor-width)' : width }}
        >
          <GiveFocusBack panelRef={popupRef} opener={opener} />
          {startOnFirstItem && <StartOnFirstItem popupRef={popupRef} />}
          {header && (
            <>
              <div id={headerId} role="presentation">
                {header}
              </div>
              <MenuPrimitive.Separator className={menuSeparatorClass} />
            </>
          )}
          {items.map((entry, index) => {
            // The list does not reorder while it is open, so an index will do for a key.
            if (entry.type === 'separator') {
              return <MenuPrimitive.Separator key={index} className={menuSeparatorClass} />;
            }
            if (entry.type === 'label') {
              return (
                <div key={index} role="presentation" className={menuLabelClass}>
                  {entry.label}
                </div>
              );
            }
            return <FloatingItem key={index} entry={entry} choose={() => choose(entry)} />;
          })}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

const inside = (container: HTMLElement | null, target: EventTarget | null | undefined) =>
  target instanceof Node && !!container?.contains(target);

export interface FloatingMenuProps extends Omit<MenuPanelProps, 'choose' | 'startOnFirstItem'> {
  open: boolean;
  onClose: () => void;
  /** What opens and closes the menu by itself, so that a press on it is not one outside. */
  triggerRef?: RefObject<HTMLElement | null>;
}

/** A menu whose caller holds whether it is open: `Menu`, `ContextMenu` and `UserMenu`. */
export function FloatingMenu({ open, onClose, triggerRef, ...panel }: FloatingMenuProps) {
  const portalTarget = useOverlayPortalTarget();
  const overlayId = useOverlayStack(open);
  return (
    <MenuPrimitive.Root
      open={open && portalTarget !== null}
      modal={false}
      onOpenChange={(next, details) => {
        if (next) return;
        const { event, reason } = details;
        const trigger = triggerRef?.current ?? null;
        // The trigger opens and closes the menu itself: closing here first would make its own press open it again.
        const onTrigger =
          inside(trigger, event.target) ||
          (event instanceof FocusEvent && inside(trigger, event.relatedTarget));
        if (reason === 'escape-key' ? !claimEscape(overlayId.current, event) : onTrigger) {
          details.cancel();
          return;
        }
        onClose();
      }}
    >
      <MenuPanel
        {...panel}
        choose={(entry) => {
          onClose();
          entry.onSelect?.();
        }}
      />
    </MenuPrimitive.Root>
  );
}
