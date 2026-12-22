'use client';

import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import {
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import { useIsMobile } from '../../hooks';
import {
  claimEscape,
  OVERLAY_FOCUSABLE_SELECTOR,
  returnFocus,
  setFocusReturn,
  useOverlayPortalTarget,
  useOverlayStack,
} from '../../overlay-shell';
import { Drawer } from '../Drawer/Drawer';
import { Icon, type IconName } from '../Icon/Icon';
import { menuItemClass, menuLabelClass, menuSeparatorClass, menuTickClass } from './look';

export interface MenuItem {
  type?: 'item';
  label: string;
  /** Optional when `href` is provided (a pure navigation entry needs no
   *  extra callback) — required otherwise. Called before the surface closes
   *  is the caller's job to avoid; `Menu`'s own wiring always closes first,
   *  then calls this. */
  onSelect?: () => void;
  /** Renders the entry as a link (`<a href>`, `role="menuitem"`) instead of
   *  a `<button>` — same href-vs-onClick convention as `MobileAppsDrawer`'s
   *  items. Framework-agnostic (a plain anchor, not `next/link`), matching
   *  every other `packages/ui` href slot. */
  href?: string;
  icon?: IconName;
  /** Styles the item as a destructive action (e.g. "Delete list"). */
  destructive?: boolean;
  disabled?: boolean;
  /**
   * Marks the item as one of a mutually-exclusive set (e.g. the active sort
   * order) — renders a leading checkmark and `role="menuitemradio"` instead
   * of `role="menuitem"`. Pass this on every item in the group, including
   * the unchecked ones, so their labels stay aligned with the checked one's
   * reserved checkmark gutter. Omit entirely for plain action items (e.g.
   * "Delete list") — they render with no reserved leading space at all.
   */
  checked?: boolean;
}

/** A non-interactive section heading above a run of items (e.g. "Sort by"). */
export interface MenuLabel {
  type: 'label';
  label: string;
}

/** A visual divider between sections. */
export interface MenuSeparator {
  type: 'separator';
}

export type MenuEntry = MenuItem | MenuLabel | MenuSeparator;

export interface MenuProps {
  /** The element that opens the menu — rendered as-is; the caller wires its
   *  onClick to flip `open` (same controlled pattern as `Popover`). */
  trigger: ReactElement;
  open: boolean;
  onClose: () => void;
  items: MenuEntry[];
  'aria-label': string;
  /** The edge of the trigger the menu lines up with; it moves where it would not fit. Default: `right`. Has no effect on a phone, where
   *  the menu is a full-width `Drawer`. */
  align?: 'left' | 'right';
  /** In pixels, or `'trigger'` for the trigger's own. Default: 288. Has no effect on a phone. */
  width?: number | 'trigger';
}

function ItemContent({ entry }: { entry: MenuItem }) {
  return (
    <>
      {entry.checked !== undefined && (
        <span className={menuTickClass} aria-hidden>
          {entry.checked && <Icon name="check" size="sm" aria-hidden />}
        </span>
      )}
      {entry.icon && <Icon name={entry.icon} size="sm" aria-hidden />}
      {entry.label}
    </>
  );
}

/** The arrow keys, Home and End go from item to item, as in the floating menu. */
function moveBetweenItems(event: KeyboardEvent<HTMLUListElement>) {
  const items = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])'),
  ];
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next = {
    ArrowDown: items[at + 1] ?? items[0],
    ArrowUp: items[at - 1] ?? items.at(-1),
    Home: items[0],
    End: items.at(-1),
  }[event.key];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

/**
 * MenuEntries — a menu's items as a list where it stands, for a surface that is not a floating menu: `Menu`'s own drawer on a phone, and
 * the components that place it themselves (`ContextMenu`, `Menubar`, `UserMenu`).
 */
export function MenuEntries({
  items,
  onSelect,
}: {
  items: MenuEntry[];
  /** Called after an item's own onSelect — typically the surface's onClose. */
  onSelect: (entry: MenuItem) => void;
}) {
  return (
    // The keys are handled for the items in it, each of which has focus of its own.
    <ul
      className="ui:m-0 ui:flex ui:list-none ui:flex-col ui:p-1"
      role="menu"
      onKeyDown={moveBetweenItems}
    >
      {items.map((entry, index) => {
        // Entries are a static, order-stable list per render — nothing
        // reorders — so an index key is safe here.
        if (entry.type === 'separator') {
          return <li key={index} role="separator" className={menuSeparatorClass} />;
        }
        if (entry.type === 'label') {
          return (
            <li key={index} role="presentation" className={menuLabelClass}>
              {entry.label}
            </li>
          );
        }
        const isCheckable = entry.checked !== undefined;
        return (
          <li key={index} role="none">
            {entry.href ? (
              <a
                role="menuitem"
                href={entry.href}
                className={menuItemClass(entry.destructive)}
                onClick={() => onSelect(entry)}
              >
                <ItemContent entry={entry} />
              </a>
            ) : (
              <button
                role={isCheckable ? 'menuitemradio' : 'menuitem'}
                aria-checked={isCheckable ? entry.checked : undefined}
                type="button"
                className={menuItemClass(entry.destructive)}
                disabled={entry.disabled}
                onClick={() => onSelect(entry)}
              >
                <ItemContent entry={entry} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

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

/** Runs once the menu is in the page. Opened from the keyboard, it starts on its first item; otherwise focus is on the menu itself. */
function OnOpening({
  popupRef,
  opener,
}: {
  popupRef: RefObject<HTMLDivElement | null>;
  opener: () => HTMLElement | null;
}) {
  const shown = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;
    shown.current = popup;
    setFocusReturn(popup, opener);
    if (document.activeElement?.matches(':focus-visible')) {
      popup.querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')?.focus();
    }
    // Only on opening: `opener` is a new function on every render, and reads a ref.
  }, []);
  // The end of a layout effect comes before the start of an overlay that an item opened, which asks where focus is going back to.
  useLayoutEffect(
    () => () => {
      if (shown.current) returnFocus(shown.current, opener());
    },
    [],
  );
  return null;
}

const inside = (container: HTMLElement | null, target: EventTarget | null | undefined) =>
  target instanceof Node && !!container?.contains(target);

/**
 * Menu — a list of actions: beside its trigger on a wide screen, a drawer from the bottom on a phone. The items may be actions, links,
 * choices of a set (`checked`), section headings (`type: 'label'`) and lines (`type: 'separator'`).
 *
 * The arrow keys, Home, End and the first letters of an item move through it, and Escape and a press outside close it (Base UI's menu,
 * drawn as shadcn/ui's `dropdown-menu`). Opened from the keyboard, it starts on the first item. Focus goes back to the trigger.
 *
 * Selecting an item both closes the menu and calls its `onSelect` — a consumer's `onSelect` never needs to call `onClose` itself.
 */
export function Menu({
  trigger,
  open,
  onClose,
  items,
  'aria-label': ariaLabel,
  align = 'right',
  width = 288,
}: MenuProps) {
  const isMobile = useIsMobile();
  const triggerRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const portalTarget = useOverlayPortalTarget();
  const overlayId = useOverlayStack(open && !isMobile);

  const choose = (entry: MenuItem) => {
    onClose();
    entry.onSelect?.();
  };

  if (isMobile) {
    return (
      <>
        {trigger}
        <Drawer open={open} onClose={onClose} aria-label={ariaLabel}>
          <MenuEntries items={items} onSelect={choose} />
        </Drawer>
      </>
    );
  }

  const opener = () =>
    triggerRef.current?.querySelector<HTMLElement>(OVERLAY_FOCUSABLE_SELECTOR) ?? null;

  return (
    <div ref={triggerRef} className="ui:relative ui:inline-flex">
      {trigger}
      <MenuPrimitive.Root
        open={open && portalTarget !== null}
        modal={false}
        onOpenChange={(next, details) => {
          if (next) return;
          const { event, reason } = details;
          // The trigger opens and closes the menu itself: closing here first would make its own press open it again.
          const onTrigger =
            inside(triggerRef.current, event.target) ||
            (event instanceof FocusEvent && inside(triggerRef.current, event.relatedTarget));
          if (reason === 'escape-key' ? !claimEscape(overlayId.current, event) : onTrigger) {
            details.cancel();
            return;
          }
          onClose();
        }}
      >
        <MenuPrimitive.Portal container={portalTarget}>
          <MenuPrimitive.Positioner
            anchor={triggerRef}
            align={align === 'left' ? 'start' : 'end'}
            sideOffset={4}
            collisionPadding={8}
            className="ui:z-[120] ui:outline-none"
          >
            <MenuPrimitive.Popup
              ref={popupRef}
              aria-label={ariaLabel}
              // `OnOpening` gives it back.
              finalFocus={false}
              className={
                'ui:max-h-[var(--available-height)] ui:max-w-[var(--available-width)] ui:overflow-y-auto ui:overscroll-contain ui:p-1 ' +
                'ui:rounded-xl ui:border ui:border-border ui:bg-popover ui:text-popover-foreground ui:[box-shadow:var(--sv-shadow-popover)] ' +
                'ui:origin-[var(--transform-origin)] ui:outline-none ui:transition-[opacity,scale] ' +
                'ui:data-starting-style:opacity-0 ui:data-starting-style:scale-95 ui:data-ending-style:opacity-0 ui:data-ending-style:scale-95'
              }
              style={{ width: width === 'trigger' ? 'var(--anchor-width)' : width }}
            >
              <OnOpening popupRef={popupRef} opener={opener} />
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
      </MenuPrimitive.Root>
    </div>
  );
}
