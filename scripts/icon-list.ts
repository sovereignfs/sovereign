/**
 * Curated Lucide icon set for the Sovereign design system.
 *
 * Add a name here and run `pnpm generate:icons` to include it in the published
 * package. Names match Lucide's kebab-case convention (https://lucide.dev/icons/).
 * The set is intentionally small — add only icons the platform chrome or plugin
 * ecosystem actively uses.
 */
export const ICON_LIST = [
  // Shell chrome
  'house',
  'settings',
  'log-out',
  'smartphone',
  // Navigation / overlay
  'chevron-right',
  'chevron-left',
  'chevron-down',
  'chevron-up',
  'circle-chevron-left',
  'menu',
  'x',
  // Actions
  'check',
  'plus',
  'trash-2',
  'pencil',
  'rotate-ccw',
  'search',
  'copy',
  // User / security
  'user',
  'users',
  'user-round-plus',
  'shield',
  'lock',
  'eye',
  'eye-off',
  // Incognito / private-session mode (Warden's composer + chat header).
  'hat-glasses',
  // Content / status
  'mail',
  // Kanban: comment count on card tiles (a comment, not an email), card/board
  // archive + restore, and due-date state on tiles.
  'message-square',
  'archive',
  'archive-restore',
  'clock',
  'bell',
  'inbox',
  'activity',
  'package',
  'database',
  'layers',
  'grid-2x2',
  'layout-dashboard',
  'layout-grid',
  'square-kanban',
  'info',
  'alert-triangle',
  'circle-check',
  'circle-x',
  'calendar',
  'sliders-horizontal',
  'ellipsis-vertical',
  'rectangle-ellipsis',
  'file',
  'folder',
  'upload',
  'download',
  'external-link',
  'arrow-left-right',
  'send',
  // Rich-text editor formatting (Docs/Plainwrite RichTextEditor toolbar)
  'list',
  'list-ordered',
  'link',
  'code',
  'rotate-cw',
  // Docs document-page overflow menu (Sync to Git / Revisions)
  'refresh-cw',
  'history',
  // Rich-text editor: insert horizontal rule
  'minus',
  // Rich-text editor: table menu trigger (insert/row/column controls)
  'table',
  // The Markdown editor's toolbar.
  'strikethrough',
  'text-quote',
  'image',
  'undo-2',
  'redo-2',
  // Sheets plugin: nav item + workbook/inbox tile icon
  'sheet',
  // Docs plugin: ThreeColumnLayout sidebar nav + folder/document tiles
  'folders',
  'folder-closed',
  'file-text',
  'folder-open',
  // Docs document-page toolbar (Share button)
  'share-2',
  // Travellog plugin: ThreeColumnLayout sidebar nav (Trips/Check-ins/Planner)
  'luggage',
  'map-pin',
  'route',
  // Sheets plugin: cell formatting toolbar (Bold/Italic/Fill color) —
  // italic previously rendered as a plain font-style-italic "I", which at
  // toolbar size reads as an unlabeled slash; the dedicated icon disambiguates
  // independent of font rendering. Bold switched alongside it for visual
  // consistency between the two toggle buttons.
  'bold',
  'italic',
  'paint-bucket',
  // Grocery item / category (Sovereign Shopper, SHP-05) — a curated set
  // covering common items directly plus a representative icon per category
  // as the fallback when no item-level match exists. See
  // plugins/sovereign-shopper's lib/icons.ts for the keyword/category maps.
  'banana',
  'apple',
  'carrot',
  'egg',
  'beef',
  'fish',
  'coffee',
  'wine',
  'beer',
  'cookie',
  'pizza',
  'candy',
  'salad',
  'milk',
  'drumstick',
  'croissant',
  'cup-soda',
  'spray-can',
  'snowflake',
  'shopping-basket',
  // Warden sidebar (RFC 0063 §10, epic task 22.10): collapse toggle + pin
  'panel-left',
  'pin',
  // Account plugin vertical nav rail (epic task 14.5): Billing section icon —
  // Profile/Security/Preferences/Notifications/Data/Activity already covered
  // by 'user'/'shield'/'sliders-horizontal'/'bell'/'lock'/'activity' above.
  'credit-card',
  // Console user actions (detail pane + mobile card): deactivate / reset MFA /
  // delete — previously hand-drawn inline SVGs with no accessible name.
  'ban',
  'shield-off',
  'user-x',
  // Apps of their own (Tusk, Fjord Web), which drew these themselves because the set lacked them:
  // the sidebar toggle, the Desk, inviting a member, the Planner, boards, and Fjord's vaults, files and kinds of repository.
  'panel-left-close',
  'panel-left-open',
  'list-todo',
  'user-plus',
  'calendar-days',
  'folder-kanban',
  'folder-lock',
  'folder-plus',
  'folder-input',
  'file-image',
  'square-text',
  'file-code-corner',
  'archive-x',
  'settings-2',
  'arrow-right-left',
  'save',
  'hard-drive',
  'notebook-pen',
  'fingerprint-pattern',
  // Lists, Inventory's categories and loyalty cards beyond groceries (Shopper's RFC 0005 and 0007): editing a list, the
  // cart a new list has, shops, hardware, electronics, clothing, gifts, garden, office, the pharmacy, a baby, a pet, home,
  // and a card and scanning it.
  'square-pen',
  'shopping-cart',
  'store',
  'hammer',
  'wrench',
  'plug',
  'laptop',
  'headphones',
  'shirt',
  'gift',
  'sprout',
  'flower-2',
  'briefcase',
  'paperclip',
  'pill',
  'baby',
  'dog',
  'sofa',
  'wallet-cards',
  'scan-barcode',
] as const;

export type IconName = (typeof ICON_LIST)[number];
