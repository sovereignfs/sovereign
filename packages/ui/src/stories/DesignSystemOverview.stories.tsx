import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { Avatar } from '../components/Avatar/Avatar';
import { AvatarStack } from '../components/AvatarStack/AvatarStack';
import { FloatingActionButton } from '../components/FloatingActionButton/FloatingActionButton';
import { PhotoGallery } from '../components/PhotoViewer/PhotoGrid';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Map } from '../map';
import { Badge } from '../components/Badge/Badge';
import { Button } from '../components/Button/Button';
import { Card } from '../components/Card/Card';
import { AppTile } from '../components/AppTile/AppTile';
import { CardTile, CardTileGrid, NewCardTile } from '../components/CardTile/CardTile';
import { Dialog } from '../components/Dialog/Dialog';
import { Drawer } from '../components/Drawer/Drawer';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { LockedState } from '../components/LockedState/LockedState';
import { RecoveryKit } from '../components/RecoveryKit/RecoveryKit';
import { OfflineGate } from '../components/OfflineGate/OfflineGate';
import { DeviceOnlyGate } from '../components/DeviceOnlyGate/DeviceOnlyGate';
import { DeviceStorageKeyGate } from '../components/DeviceStorageKeyGate/DeviceStorageKeyGate';
import { FormField } from '../components/FormField/FormField';
import { Icon } from '../components/Icon/Icon';
import type { IconName } from '../components/Icon/Icon';
import { IconPicker } from '../components/IconPicker/IconPicker';
import { ColorPicker } from '../components/ColorPicker/ColorPicker';
import { QuantityStepper } from '../components/QuantityStepper/QuantityStepper';
import { CheckableListRow } from '../components/CheckableListRow/CheckableListRow';
import { Input } from '../components/Input/Input';
import { CodeTextarea } from '../components/CodeTextarea/CodeTextarea';
import { SourceEditor } from '../components/SourceEditor/SourceEditor';
import { CompareView } from '../components/CompareView/CompareView';
import { MergeView } from '../components/MergeView/MergeView';
import { MarkdownEditor } from '../components/MarkdownEditor/MarkdownEditor';
import { Textarea } from '../components/Textarea/Textarea';
import { StatusBadge } from '../components/StatusBadge/StatusBadge';
import { SplitPane } from '../components/SplitPane/SplitPane';
import { ThreeColumnLayout } from '../components/ThreeColumnLayout/ThreeColumnLayout';
import { HeaderFooterLayout } from '../components/HeaderFooterLayout/HeaderFooterLayout';
import { RootLayout } from '../components/RootLayout/RootLayout';
import { PageLayout } from '../components/PageLayout/PageLayout';
import { TagInput } from '../components/TagInput/TagInput';
import { SuggestionInput } from '../components/SuggestionInput/SuggestionInput';
import { AppsLauncher } from '../components/AppsLauncher/AppsLauncher';
import { Header } from '../components/Header/Header';
import { MobileAppsDrawer } from '../components/MobileAppsDrawer/MobileAppsDrawer';
import { MobileFooter } from '../components/MobileFooter/MobileFooter';
import { MobileHeader } from '../components/MobileHeader/MobileHeader';
import { NavList } from '../components/NavList/NavList';
import { NavTabs } from '../components/NavTabs/NavTabs';
import { NotificationsPanel } from '../components/NotificationsPanel/NotificationsPanel';
import { PageHeader } from '../components/PageHeader/PageHeader';
import { PageContainer } from '../components/PageContainer/PageContainer';
import { Stack } from '../components/Stack/Stack';
import { Row } from '../components/Row/Row';
import { Grid } from '../components/Grid/Grid';
import { Section } from '../components/Section/Section';
import { FormDialog } from '../components/FormDialog/FormDialog';
import { FormLayout } from '../components/FormLayout/FormLayout';
import { List, ListRow } from '../components/ListRow/ListRow';
import { Popover } from '../components/Popover/Popover';
import { UserMenu } from '../components/UserMenu/UserMenu';
import { Wordmark } from '../components/Wordmark/Wordmark';
import { ResponsiveSurface } from '../components/ResponsiveSurface/ResponsiveSurface';
import { SwipableMobileCarousel } from '../components/SwipableMobileCarousel/SwipableMobileCarousel';
import { SwipableMobileCarouselSlide } from '../components/SwipableMobileCarousel/SwipableMobileCarouselSlide';
import { SwipableMobileCarouselSlideHeader } from '../components/SwipableMobileCarousel/SwipableMobileCarouselSlideHeader';
import { SwipableMobileCarouselSlideBody } from '../components/SwipableMobileCarousel/SwipableMobileCarouselSlideBody';
import { SwipableMobileCarouselDots } from '../components/SwipableMobileCarouselDots/SwipableMobileCarouselDots';
import { SwipeStack } from '../components/SwipeStack/SwipeStack';
import { SwipeStackCard } from '../components/SwipeStack/SwipeStackCard';
import { SegmentedControl } from '../components/SegmentedControl/SegmentedControl';
import { Select } from '../components/Select/Select';
import { Spinner } from '../components/Spinner/Spinner';
import { SystemBanner } from '../components/SystemBanner/SystemBanner';
import { InstallHint } from '../components/InstallPrompt/InstallPrompt';
import { UpdateNotice } from '../components/UpdateNotice/UpdateNotice';
import { DeviceVaultControl } from '../components/DeviceVaultControl/DeviceVaultControl';
import { DeviceVaultOffer } from '../components/DeviceVaultOffer/DeviceVaultOffer';
import { DeviceVaultSetup } from '../components/DeviceVaultSetup/DeviceVaultSetup';
import { DeviceVaultUnlock } from '../components/DeviceVaultUnlock/DeviceVaultUnlock';
import { PushControl } from '../components/PushControl/PushControl';
import { SettingsDialog } from '../components/SettingsDialog/SettingsDialog';
import { AppSidebar } from '../components/AppSidebar/AppSidebar';
import { Barcode } from '../components/Barcode/Barcode';
import { Tabs } from '../components/Tabs/Tabs';
import { ToastProvider, useToast } from '../components/Toast/Toast';
import { Toggle } from '../components/Toggle/Toggle';
import { ButtonLink } from '../components/ButtonLink/ButtonLink';
import { CopyButton } from '../components/CopyButton/CopyButton';
import { QrCode } from '../components/QrCode/QrCode';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { Checkbox } from '../components/Checkbox/Checkbox';
import { RadioGroup } from '../components/RadioGroup/RadioGroup';
import { Slider } from '../components/Slider/Slider';
import { Progress } from '../components/Progress/Progress';
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
} from '../components/Table/Table';
import { Alert } from '../components/Alert/Alert';
import { Breadcrumb } from '../components/Breadcrumb/Breadcrumb';
import { LegalLinks } from '../components/LegalLinks/LegalLinks';
import { SignInForm } from '../components/Auth/SignInForm';
import { SignUpForm } from '../components/Auth/SignUpForm';
import { ForgotPasswordForm } from '../components/Auth/ForgotPasswordForm';
import { ResetPasswordForm } from '../components/Auth/ResetPasswordForm';
import { TwoFactorForm } from '../components/Auth/TwoFactorForm';
import { SessionsPanel } from '../components/Account/SessionsPanel';
import { ChangePasswordForm } from '../components/Account/ChangePasswordForm';
import { LinkSovereignPanel } from '../components/Account/LinkSovereignPanel';
import { TwoFactorPanel } from '../components/Account/TwoFactorPanel';
import { ProfilePanel } from '../components/Account/ProfilePanel';
import { ConsentPrompt } from '../components/ConsentPrompt/ConsentPrompt';
import { Markdown } from '../components/Markdown/Markdown';
import { Pagination } from '../components/Pagination/Pagination';
import { Kbd } from '../components/Kbd/Kbd';
import { Accordion } from '../components/Accordion/Accordion';
import { AspectRatio } from '../components/AspectRatio/AspectRatio';
import { InputGroup } from '../components/InputGroup/InputGroup';
import { InputOTP } from '../components/InputOTP/InputOTP';
import { Separator } from '../components/Separator/Separator';
import { Skeleton } from '../components/Skeleton/Skeleton';
import { ToggleButton } from '../components/ToggleButton/ToggleButton';
import { ToggleButtonGroup } from '../components/ToggleButton/ToggleButtonGroup';
import { ButtonGroup } from '../components/ButtonGroup/ButtonGroup';
import { Item } from '../components/Item/Item';
import { Label } from '../components/Label/Label';
import { ScrollArea } from '../components/ScrollArea/ScrollArea';
import { Typography } from '../components/Typography/Typography';
import { Marker } from '../components/Marker/Marker';
import { Message } from '../components/Message/Message';
import { MessageScroller } from '../components/MessageScroller/MessageScroller';
import { HoverCard } from '../components/HoverCard/HoverCard';
import { ContextMenu } from '../components/ContextMenu/ContextMenu';
import { Command } from '../components/Command/Command';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '../components/Resizable/Resizable';
import { DataTable } from '../components/DataTable/DataTable';
import { Combobox } from '../components/Combobox/Combobox';
import { NavigationMenu } from '../components/NavigationMenu/NavigationMenu';
import { Menubar } from '../components/Menubar/Menubar';
import { Collapsible } from '../components/Collapsible/Collapsible';
import { DragHandleRow } from '../components/DragHandleRow/DragHandleRow';
import { GripIcon } from '../components/GripIcon/GripIcon';
import { StepStrip, type StepStripItem } from '../components/StepStrip/StepStrip';
import { FileDropzone } from '../components/FileDropzone/FileDropzone';
import { OverlayHeader } from '../components/OverlayHeader/OverlayHeader';
import { Sheet } from '../components/Sheet/Sheet';
import { ConfirmDialog } from '../components/ConfirmDialog/ConfirmDialog';
import { ExportPanel } from '../components/ExportPanel/ExportPanel';
import { Menu, MenuEntries } from '../components/Menu/Menu';
import { Calendar } from '../components/Calendar/Calendar';
import { DatePicker } from '../components/DatePicker/DatePicker';
import { CurrencyInput } from '../components/CurrencyInput/CurrencyInput';
import { BalanceChip } from '../components/BalanceChip/BalanceChip';
import {
  SplitMethodSelector,
  type SplitMethod,
} from '../components/SplitMethodSelector/SplitMethodSelector';
import {
  MemberMultiSelect,
  type MemberMultiSelectOption,
} from '../components/MemberMultiSelect/MemberMultiSelect';

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

const ff = 'var(--sv-font-family)';
const ffm = 'var(--sv-font-family-mono)';

function Heading({ level = 2, children }: { level?: 1 | 2 | 3; children: React.ReactNode }) {
  const sizes: Record<number, string> = { 1: '2rem', 2: '1.25rem', 3: '1rem' };
  const weights: Record<number, number> = { 1: 700, 2: 600, 3: 600 };
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <Tag
      style={{
        fontFamily: ff,
        fontSize: sizes[level],
        fontWeight: weights[level],
        color: 'var(--sv-color-text-primary)',
        margin: 0,
        lineHeight: 1.2,
      }}
    >
      {children}
    </Tag>
  );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div
      style={{
        paddingBottom: 'var(--sv-space-3)',
        borderBottom: '2px solid var(--sv-color-accent)',
        marginBottom: 'var(--sv-space-5)',
      }}
    >
      <Heading level={2}>{title}</Heading>
      {subtitle && (
        <p
          style={{
            fontFamily: ff,
            fontSize: 'var(--sv-font-size-sm)',
            color: 'var(--sv-color-text-muted)',
            marginTop: 'var(--sv-space-1)',
          }}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre
      style={{
        fontFamily: ffm,
        fontSize: 'var(--sv-font-size-xs)',
        background: 'var(--sv-color-surface-sunken)',
        border: '1px solid var(--sv-color-border)',
        borderRadius: 'var(--sv-radius-md)',
        padding: 'var(--sv-space-3) var(--sv-space-4)',
        color: 'var(--sv-color-text-primary)',
        overflowX: 'auto',
        margin: 0,
        lineHeight: 1.6,
        whiteSpace: 'pre',
      }}
    >
      {children}
    </pre>
  );
}

function DemoBox({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        background: 'var(--sv-color-surface-sunken)',
        border: '1px solid var(--sv-color-border)',
        borderRadius: 'var(--sv-radius-lg)',
        padding: 'var(--sv-space-4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--sv-space-3)',
        flexWrap: 'wrap',
        minHeight: 80,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        display: 'inline-block',
        fontFamily: ffm,
        fontSize: '0.6875rem',
        fontWeight: 600,
        letterSpacing: '0.03em',
        background: 'var(--sv-color-surface-sunken)',
        border: '1px solid var(--sv-color-border)',
        color: 'var(--sv-color-text-muted)',
        borderRadius: 'var(--sv-radius-full)',
        padding: '2px 10px',
      }}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Color groups
// ---------------------------------------------------------------------------

const COLOR_GROUPS: Array<{
  label: string;
  usage: string;
  tokens: Array<{ token: string; name: string }>;
}> = [
  {
    label: 'Surface',
    usage: 'Page backgrounds and card elevations.',
    tokens: [
      { token: '--sv-color-surface', name: 'surface' },
      { token: '--sv-color-surface-sunken', name: 'surface-sunken' },
      { token: '--sv-color-surface-raised', name: 'surface-raised' },
    ],
  },
  {
    label: 'Text',
    usage: 'Copy hierarchy from primary body to disabled hints.',
    tokens: [
      { token: '--sv-color-text-primary', name: 'text-primary' },
      { token: '--sv-color-text-muted', name: 'text-muted' },
      { token: '--sv-color-text-subtle', name: 'text-subtle' },
      { token: '--sv-color-text-on-accent', name: 'text-on-accent' },
      { token: '--sv-color-text-on-error', name: 'text-on-error' },
      { token: '--sv-color-text-on-success', name: 'text-on-success' },
      { token: '--sv-color-text-on-light-fill', name: 'text-on-light-fill' },
      { token: '--sv-color-text-on-dark-fill', name: 'text-on-dark-fill' },
    ],
  },
  {
    label: 'Border',
    usage: 'Dividers, input outlines, and card edges.',
    tokens: [
      { token: '--sv-color-border', name: 'border' },
      { token: '--sv-color-border-strong', name: 'border-strong' },
    ],
  },
  {
    label: 'Shadow',
    usage:
      'High-contrast shadow color for theme presets with hard offset shadows (RFC 0094). Unused by the default theme.',
    tokens: [{ token: '--sv-color-shadow-strong', name: 'shadow-strong' }],
  },
  {
    label: 'Accent',
    usage:
      'Primary interactive color. Monochrome by default; instance admins override with their brand color.',
    tokens: [
      { token: '--sv-color-accent', name: 'accent' },
      { token: '--sv-color-accent-hover', name: 'accent-hover' },
      { token: '--sv-color-focus-ring', name: 'focus-ring' },
    ],
  },
  {
    label: 'Error',
    usage: 'Destructive states, form validation errors, critical banners.',
    tokens: [
      { token: '--sv-color-error-surface', name: 'error-surface' },
      { token: '--sv-color-error-text', name: 'error-text' },
      { token: '--sv-color-error-border', name: 'error-border' },
      { token: '--sv-color-error-solid', name: 'error-solid' },
    ],
  },
  {
    label: 'Warning',
    usage: 'Caution states, expiring licenses, near-limit notices.',
    tokens: [
      { token: '--sv-color-warning-surface', name: 'warning-surface' },
      { token: '--sv-color-warning-text', name: 'warning-text' },
      { token: '--sv-color-warning-border', name: 'warning-border' },
    ],
  },
  {
    label: 'Success',
    usage: 'Positive confirmations, completed actions, healthy status.',
    tokens: [
      { token: '--sv-color-success-surface', name: 'success-surface' },
      { token: '--sv-color-success-text', name: 'success-text' },
      { token: '--sv-color-success-border', name: 'success-border' },
      { token: '--sv-color-success-solid', name: 'success-solid' },
    ],
  },
  {
    label: 'Info',
    usage: 'Informational notices and neutral callouts.',
    tokens: [
      { token: '--sv-color-info-surface', name: 'info-surface' },
      { token: '--sv-color-info-text', name: 'info-text' },
      { token: '--sv-color-info-border', name: 'info-border' },
    ],
  },
];

function ColorSwatch({ token, name }: { token: string; name: string }) {
  const value =
    typeof window !== 'undefined'
      ? getComputedStyle(document.documentElement).getPropertyValue(token).trim()
      : '';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 160px' }}>
      <div
        style={{
          height: 44,
          borderRadius: 'var(--sv-radius-md)',
          background: `var(${token})`,
          border: '1px solid var(--sv-color-border)',
        }}
      />
      <div>
        <p
          style={{
            fontFamily: ffm,
            fontSize: '0.6875rem',
            color: 'var(--sv-color-text-primary)',
            margin: 0,
          }}
        >
          --sv-color-{name}
        </p>
        <p
          style={{
            fontFamily: ffm,
            fontSize: '0.6875rem',
            color: 'var(--sv-color-text-muted)',
            margin: 0,
          }}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function ColorGroup({
  label,
  usage,
  tokens,
}: {
  label: string;
  usage: string;
  tokens: Array<{ token: string; name: string }>;
}) {
  return (
    <div style={{ marginBottom: 'var(--sv-space-8)' }}>
      <div style={{ marginBottom: 'var(--sv-space-3)' }}>
        <Heading level={3}>{label}</Heading>
        <p
          style={{
            fontFamily: ff,
            fontSize: 'var(--sv-font-size-caption)',
            color: 'var(--sv-color-text-muted)',
            margin: '4px 0 0',
          }}
        >
          {usage}
        </p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sv-space-4)' }}>
        {tokens.map((t) => (
          <ColorSwatch key={t.token} token={t.token} name={t.name} />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------

const TYPE_SCALE: Array<{ token: string; label: string; note: string }> = [
  { token: '--sv-font-size-3xl', label: '3xl — 32px', note: 'Document title style' },
  { token: '--sv-font-size-2xl', label: '2xl — 24px', note: 'Page titles' },
  { token: '--sv-font-size-xl', label: 'xl — 20px', note: 'Section headings' },
  { token: '--sv-font-size-lg', label: 'lg — 18px', note: 'Sub-headings' },
  { token: '--sv-font-size-md', label: 'md — 16px', note: 'Body (base)' },
  { token: '--sv-font-size-sm', label: 'sm — 14px', note: 'Body copy, labels' },
  { token: '--sv-font-size-caption', label: 'caption — 13px', note: 'Secondary / supporting copy' },
  { token: '--sv-font-size-xs', label: 'xs — 12px', note: 'Mono identifiers, badges' },
  { token: '--sv-font-size-label', label: 'label — 11px', note: 'All-caps section labels' },
  {
    token: '--sv-font-size-2xs',
    label: '2xs — 10px',
    note: 'Badge size="xs" — smallest badge tier',
  },
];

// ---------------------------------------------------------------------------
// Component cards
// ---------------------------------------------------------------------------

function ComponentCard({
  name,
  importLine,
  usage,
  children,
}: {
  name: string;
  importLine: string;
  usage: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        border: '1px solid var(--sv-color-border)',
        borderRadius: 'var(--sv-radius-xl)',
        overflow: 'hidden',
        background: 'var(--sv-color-surface)',
        boxShadow: 'var(--sv-shadow-card)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: 'var(--sv-space-4)',
          borderBottom: '1px solid var(--sv-color-border)',
          background: 'var(--sv-color-surface-sunken)',
        }}
      >
        <Heading level={3}>{name}</Heading>
        <p
          style={{
            fontFamily: ff,
            fontSize: 'var(--sv-font-size-caption)',
            color: 'var(--sv-color-text-muted)',
            margin: '4px 0 0',
          }}
        >
          {usage}
        </p>
      </div>
      {/* Demo */}
      <div
        style={{
          padding: 'var(--sv-space-5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 96,
          gap: 'var(--sv-space-3)',
          flexWrap: 'wrap',
          flexGrow: 1,
        }}
      >
        {children}
      </div>
      {/* Import */}
      <div style={{ padding: 'var(--sv-space-3) var(--sv-space-4)' }}>
        <code
          style={{
            fontFamily: ffm,
            fontSize: '0.6875rem',
            color: 'var(--sv-color-text-muted)',
            display: 'block',
          }}
        >
          {importLine}
        </code>
      </div>
    </div>
  );
}

// A small pattern with the three finder squares: enough to look like a code (real ones come from an encoder).
const DEMO_QR = Array.from({ length: 21 }, (_, y) =>
  Array.from({ length: 21 }, (_, x) => {
    const finder = (cx: number, cy: number) =>
      x >= cx && x < cx + 7 && y >= cy && y < cy + 7
        ? x === cx ||
          x === cx + 6 ||
          y === cy ||
          y === cy + 6 ||
          (x >= cx + 2 && x <= cx + 4 && y >= cy + 2 && y <= cy + 4)
        : undefined;
    return finder(0, 0) ?? finder(14, 0) ?? finder(0, 14) ?? (x * 7 + y * 13) % 5 < 2;
  }),
);

// Interactive wrappers

function ToggleDemo() {
  const [on, setOn] = useState(false);
  return <Toggle checked={on} onChange={setOn} aria-label="Enable feature" />;
}

function InputOTPDemo() {
  const [code, setCode] = useState('482');
  return <InputOTP aria-label="Code" value={code} onChange={setCode} />;
}

function ToggleButtonDemo() {
  const [on, setOn] = useState(true);
  return (
    <ToggleButton size="sm" pressed={on} onPressedChange={setOn}>
      Only mine
    </ToggleButton>
  );
}

function ToggleButtonGroupDemo() {
  const [days, setDays] = useState(['mon']);
  return (
    <ToggleButtonGroup
      size="sm"
      aria-label="Repeat on"
      value={days}
      onChange={setDays}
      options={[
        { value: 'mon', label: 'Mon' },
        { value: 'tue', label: 'Tue' },
        { value: 'wed', label: 'Wed' },
      ]}
    />
  );
}

function SegmentedDemo() {
  const [v, setV] = useState<'user' | 'admin'>('user');
  return (
    <SegmentedControl
      value={v}
      onChange={setV}
      options={[
        { label: 'User', value: 'user' },
        { label: 'Admin', value: 'admin' },
      ]}
      aria-label="Role"
    />
  );
}

function TabsDemo() {
  const [tab, setTab] = useState('profile');
  return (
    <div style={{ width: '100%', fontFamily: ff }}>
      <Tabs
        items={[
          { label: 'Profile', value: 'profile' },
          { label: 'Security', value: 'security' },
          { label: 'Data', value: 'data' },
        ]}
        value={tab}
        onChange={setTab}
        aria-label="Account"
      />
    </div>
  );
}

function CommandDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Open command palette
      </Button>
      <Command
        open={open}
        onClose={() => setOpen(false)}
        aria-label="Command palette"
        items={[
          {
            id: 'new',
            label: 'New conversation',
            group: 'Actions',
            icon: 'plus',
            onSelect: () => {},
          },
          {
            id: 'export',
            label: 'Export chat',
            group: 'Actions',
            icon: 'upload',
            onSelect: () => {},
          },
          {
            id: 'profile',
            label: 'Go to profile',
            group: 'Navigation',
            icon: 'user',
            onSelect: () => {},
          },
        ]}
      />
    </>
  );
}

function ComboboxDemo() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <div style={{ width: 240 }}>
      <Combobox
        options={[
          { value: 'tasks', label: 'sovereign-tasks' },
          { value: 'ledger', label: 'sovereign-ledger' },
          { value: 'shopper', label: 'sovereign-shopper' },
        ]}
        value={value}
        onChange={setValue}
        placeholder="Select a plugin"
        aria-label="Plugin"
      />
    </div>
  );
}

function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Open dialog
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} size="sm" aria-label="Example dialog">
        <div style={{ padding: 24, fontFamily: ff }}>
          <Heading level={3}>Confirm action</Heading>
          <p
            style={{
              color: 'var(--sv-color-text-muted)',
              fontSize: 'var(--sv-font-size-sm)',
              margin: '12px 0 20px',
            }}
          >
            This will permanently delete the item. Are you sure?
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="destructive" size="sm" onClick={() => setOpen(false)}>
              Delete
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function DrawerDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Open drawer
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} aria-label="Navigation">
        <ul style={{ listStyle: 'none', margin: 0, padding: '8px 0' }}>
          {(['Home', 'Settings', 'Account'] as const).map((item) => (
            <li key={item}>
              <button
                onClick={() => setOpen(false)}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '12px 20px',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 15,
                  textAlign: 'left',
                  color: 'var(--sv-color-text-primary)',
                  fontFamily: ff,
                }}
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      </Drawer>
    </>
  );
}

function MobileAppsDrawerDemo() {
  const [open, setOpen] = useState(false);
  const items = [
    { key: 'home', icon: <Icon name="house" size="lg" aria-hidden />, label: 'Home' },
    { key: 'notes', icon: <Icon name="file" size="lg" aria-hidden />, label: 'Notes' },
    { key: 'gallery', icon: <Icon name="grid-2x2" size="lg" aria-hidden />, label: 'Gallery' },
  ];
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Open drawer
      </Button>
      <MobileAppsDrawer
        open={open}
        onClose={() => setOpen(false)}
        aria-label="Sections"
        items={items.map((item) => ({ ...item, onClick: () => setOpen(false) }))}
      />
    </>
  );
}

function PopoverDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      align="left"
      aria-label="Options menu"
      trigger={
        <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>
          <Icon name="settings" size="sm" aria-hidden /> Options
        </Button>
      }
    >
      <div style={{ padding: 'var(--sv-space-3)', fontFamily: ff }}>
        {['Edit', 'Duplicate', 'Delete'].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setOpen(false)}
            style={{
              display: 'block',
              width: '100%',
              padding: '8px 12px',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontSize: 'var(--sv-font-size-sm)',
              textAlign: 'left',
              color:
                item === 'Delete' ? 'var(--sv-color-error-text)' : 'var(--sv-color-text-primary)',
              fontFamily: ff,
              borderRadius: 'var(--sv-radius-sm)',
            }}
          >
            {item}
          </button>
        ))}
      </div>
    </Popover>
  );
}

function OverlayHeaderDemo() {
  return (
    <div
      style={{
        width: '100%',
        maxWidth: 360,
        border: '1px solid var(--sv-color-border)',
        borderRadius: 'var(--sv-radius-lg)',
        overflow: 'hidden',
      }}
    >
      <OverlayHeader
        title="Edit list"
        onClose={() => {}}
        onBack={() => {}}
        action={
          <Button size="sm" variant="ghost" onClick={() => {}}>
            Save
          </Button>
        }
      />
    </div>
  );
}

function SheetDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Open sheet
      </Button>
      {/* Storybook has no --sv-shell-header-height/--sv-shell-footer-height, so
          the panel fills this fixed-height preview box instead of the real
          app's header-to-footer region — same component, just no shell
          around it here. */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 360,
          height: 280,
          marginTop: 12,
          border: '1px solid var(--sv-color-border)',
          borderRadius: 'var(--sv-radius-lg)',
          overflow: 'hidden',
        }}
      >
        <div style={{ position: 'absolute', inset: 0 }}>
          <Sheet
            open={open}
            onClose={() => setOpen(false)}
            title="Task detail"
            aria-label="Task detail"
          >
            <div
              style={{
                padding: 16,
                fontFamily: ff,
                fontSize: 14,
                color: 'var(--sv-color-text-muted)',
              }}
            >
              Full-page overlay content — same pattern the tasks plugin used for its task-detail and
              list-edit panels.
            </div>
          </Sheet>
        </div>
      </div>
    </>
  );
}

function ConfirmDialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="destructive" onClick={() => setOpen(true)}>
        Remove passkey
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
        title="Remove passkey"
        message="You will no longer be able to sign in with this passkey."
        confirmLabel="Remove"
        destructive
      />
    </>
  );
}

function FormDialogDemo() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        New list
      </Button>
      <FormDialog
        open={open}
        onClose={close}
        onSubmit={close}
        title="New list"
        submitLabel="Make the list"
      >
        <FormField label="Name">{(field) => <Input {...field} autoComplete="off" />}</FormField>
      </FormDialog>
    </>
  );
}

function MenuDemo() {
  const [open, setOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'manual' | 'title' | 'due'>('manual');
  return (
    <Menu
      open={open}
      onClose={() => setOpen(false)}
      aria-label="List actions"
      align="left"
      trigger={
        <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>
          <Icon name="settings" size="sm" aria-hidden /> Actions
        </Button>
      }
      items={[
        { type: 'label', label: 'Sort by' },
        { label: 'Manual', checked: sortBy === 'manual', onSelect: () => setSortBy('manual') },
        { label: 'Title', checked: sortBy === 'title', onSelect: () => setSortBy('title') },
        { label: 'Due date', checked: sortBy === 'due', onSelect: () => setSortBy('due') },
        { type: 'separator' },
        { label: 'Rename', icon: 'pencil', onSelect: () => {} },
        { label: 'Duplicate', icon: 'plus', onSelect: () => {} },
        { label: 'Delete', icon: 'trash-2', destructive: true, onSelect: () => {} },
      ]}
    />
  );
}

function MenuEntriesDemo() {
  return (
    <div style={{ width: '100%', maxWidth: 240 }}>
      <MenuEntries
        items={[
          { type: 'label', label: 'Sort by' },
          { label: 'Manual', checked: true },
          { label: 'Title', checked: false },
          { type: 'separator' },
          { label: 'Rename', icon: 'pencil' },
          { label: 'Delete', icon: 'trash-2', destructive: true },
        ]}
        onSelect={() => {}}
      />
    </div>
  );
}

function CalendarDemo() {
  const [value, setValue] = useState<Date | null>(new Date());
  return (
    <div style={{ width: '100%', maxWidth: 320 }}>
      <Calendar value={value} onChange={setValue} aria-label="Example calendar" />
    </div>
  );
}

function DatePickerDemo() {
  const [value, setValue] = useState<Date | null>(null);
  return (
    <div style={{ width: '100%', maxWidth: 240 }}>
      <DatePicker
        value={value}
        onChange={setValue}
        aria-label="Due date"
        placeholder="Select date"
      />
    </div>
  );
}

function ToastDemo() {
  const { show } = useToast();
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={() =>
        show({
          title: 'Plugin installed',
          message: 'Tasks v1.2.0 is now active.',
          category: 'success',
        })
      }
    >
      Fire toast
    </Button>
  );
}

function TagInputDemo() {
  const [tags, setTags] = useState(['draft', 'frontmatter']);
  return <TagInput value={tags} onChange={setTags} aria-label="Tags" />;
}

function QuantityStepperDemo() {
  const [value, setValue] = useState(6);
  return <QuantityStepper value={value} onChange={setValue} unit="pcs" aria-label="Quantity" />;
}

function CheckableListRowDemo() {
  const [checked, setChecked] = useState(false);
  return (
    <div style={{ width: '100%' }}>
      <CheckableListRow
        checked={checked}
        onCheckedChange={setChecked}
        label="Bananas"
        icon={<Icon name="banana" size="md" aria-hidden />}
        trailing={<span style={{ fontSize: 13, color: 'var(--sv-color-text-muted)' }}>6 pcs</span>}
      />
    </div>
  );
}

function CurrencyInputDemo() {
  const [cents, setCents] = useState<number | null>(4250);
  return (
    <CurrencyInput
      valueCents={cents}
      onValueChange={setCents}
      placeholder="0.00"
      aria-label="Amount"
    />
  );
}

function SplitMethodSelectorDemo() {
  const [value, setValue] = useState<SplitMethod>('equal');
  return <SplitMethodSelector value={value} onChange={setValue} />;
}

const MEMBER_MULTI_SELECT_OPTIONS: MemberMultiSelectOption[] = [
  { id: '1', label: 'Priya' },
  { id: '2', label: 'Jamie (guest)' },
  { id: '3', label: 'Sam' },
];

function MemberMultiSelectDemo() {
  const [selected, setSelected] = useState<Set<string>>(new Set(['1', '3']));
  return (
    <div style={{ width: '100%' }}>
      <MemberMultiSelect
        options={MEMBER_MULTI_SELECT_OPTIONS}
        selectedIds={selected}
        onToggle={(id, checked) => {
          setSelected((prev) => {
            const next = new Set(prev);
            if (checked) next.add(id);
            else next.delete(id);
            return next;
          });
        }}
        label="Split between"
      />
    </div>
  );
}

function FileDropzoneDemo() {
  const [file, setFile] = useState<File | null>(null);
  return (
    <div style={{ width: '100%' }}>
      <FileDropzone
        ariaLabel="Upload ZIP file"
        accept=".zip,application/zip"
        label={file ? file.name : 'Choose a ZIP file'}
        hint={file ? `${(file.size / 1024).toFixed(0)} KB` : 'or drag and drop here'}
        onFileSelect={setFile}
      />
    </div>
  );
}

interface StepStripDemoStop extends StepStripItem {
  label: string;
  sublabel: string;
}

const STEP_STRIP_DEMO_STOPS: StepStripDemoStop[] = [
  { id: 'lisbon', label: 'Lisbon', sublabel: 'Aug 26 – 28' },
  { id: 'porto', label: 'Porto', sublabel: 'Aug 28 – 30' },
];

function StepStripDemo() {
  const [activeId, setActiveId] = useState('lisbon');
  return (
    <StepStrip
      items={STEP_STRIP_DEMO_STOPS}
      activeId={activeId}
      aria-label="Trip stops"
      onAdd={() => undefined}
      addLabel="Add a stop"
      renderItem={(stop, { isActive }) => (
        <button
          type="button"
          onClick={() => setActiveId(stop.id)}
          style={{
            boxSizing: 'border-box',
            minWidth: '150px',
            padding: 'var(--sv-space-3) var(--sv-space-4)',
            borderRadius: 'var(--sv-radius-lg)',
            border: `1px solid ${isActive ? 'var(--sv-color-text-primary)' : 'var(--sv-color-border)'}`,
            background: isActive
              ? 'var(--sv-color-text-primary)'
              : 'var(--sv-color-surface-raised)',
            color: isActive ? 'var(--sv-color-surface)' : 'var(--sv-color-text-primary)',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{ fontWeight: 600, fontSize: 'var(--sv-font-size-sm)' }}>{stop.label}</div>
          <div style={{ fontSize: 'var(--sv-font-size-xs)', opacity: 0.8 }}>{stop.sublabel}</div>
        </button>
      )}
    />
  );
}

function ResponsiveSurfaceDemo() {
  return (
    <div
      style={{
        border: '1px dashed var(--sv-color-border)',
        borderRadius: 'var(--sv-radius-md)',
        padding: 'var(--sv-space-4)',
        fontFamily: ff,
        fontSize: 'var(--sv-font-size-sm)',
        color: 'var(--sv-color-text-muted)',
      }}
    >
      <ResponsiveSurface
        web={
          <span style={{ color: 'var(--sv-color-text-primary)' }}>
            Web tree (resize below 768px)
          </span>
        }
        mobile={<span style={{ color: 'var(--sv-color-text-primary)' }}>Mobile tree</span>}
      />
    </div>
  );
}

const SWIPABLE_CAROUSEL_DEMO_SLIDES = [
  { key: 'lists', label: 'Lists' },
  { key: 'groceries', label: 'Groceries' },
  { key: 'errands', label: 'Errands' },
];

function SwipableMobileCarouselDemo() {
  const [activeIndex, setActiveIndex] = useState(0);
  return (
    <div
      style={{
        height: 220,
        border: '1px solid var(--sv-color-border)',
        borderRadius: 'var(--sv-radius-md)',
        overflow: 'hidden',
      }}
    >
      <SwipableMobileCarousel
        activeIndex={activeIndex}
        onSettle={setActiveIndex}
        aria-label="Task lists"
      >
        {SWIPABLE_CAROUSEL_DEMO_SLIDES.map((slide) => (
          <SwipableMobileCarouselSlide key={slide.key} slideKey={slide.key} label={slide.label}>
            <SwipableMobileCarouselSlideHeader>
              <div
                style={{
                  padding: 'var(--sv-space-3)',
                  fontFamily: ff,
                  fontWeight: 'var(--sv-font-weight-semibold)',
                  color: 'var(--sv-color-text-primary)',
                }}
              >
                {slide.label}
              </div>
            </SwipableMobileCarouselSlideHeader>
            <SwipableMobileCarouselSlideBody>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  fontFamily: ff,
                  color: 'var(--sv-color-text-muted)',
                }}
              >
                {slide.label} content
              </div>
            </SwipableMobileCarouselSlideBody>
          </SwipableMobileCarouselSlide>
        ))}
      </SwipableMobileCarousel>
    </div>
  );
}

function SwipableMobileCarouselDotsDemo() {
  const [activeIndex, setActiveIndex] = useState(0);
  return (
    <SwipableMobileCarouselDots
      count={3}
      activeIndex={activeIndex}
      onJump={setActiveIndex}
      labels={['Lists', 'Groceries', 'Errands']}
      aria-label="Task lists"
    />
  );
}

const SWIPE_STACK_DEMO_CARDS = [
  { id: 'water-plants', title: 'Water the plants' },
  { id: 'standup', title: 'Team standup · 9:30am' },
  { id: 'groceries', title: 'Buy groceries' },
];

function SwipeStackDemo() {
  return (
    <div style={{ height: 260, maxWidth: 320 }}>
      <SwipeStack
        aria-label="Today's agenda"
        directions={{
          up: { label: 'Done', icon: 'check' },
          down: { label: 'Defer', icon: 'history' },
        }}
        onSwipe={() => {}}
      >
        {SWIPE_STACK_DEMO_CARDS.map((card) => (
          <SwipeStackCard key={card.id} cardId={card.id}>
            <div
              style={{
                height: '100%',
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 'var(--sv-space-4)',
                fontFamily: ff,
                fontWeight: 'var(--sv-font-weight-semibold)',
                color: 'var(--sv-color-text-primary)',
                textAlign: 'center',
              }}
            >
              {card.title}
            </div>
          </SwipeStackCard>
        ))}
      </SwipeStack>
    </div>
  );
}

function IconPickerDemo() {
  const [value, setValue] = useState<IconName | null>('banana');
  const options: IconName[] = [
    'banana',
    'apple',
    'carrot',
    'egg',
    'milk',
    'beef',
    'drumstick',
    'fish',
    'croissant',
    'cookie',
  ];
  return (
    <IconPicker
      value={value}
      onChange={setValue}
      options={options}
      aria-label="Item icon"
      triggerLabel={value ?? 'Choose icon'}
    />
  );
}

function ColorPickerDemo() {
  const [value, setValue] = useState<string | null>('#b5c9e8');
  const swatches = [
    { label: 'Sky', value: '#b5c9e8' },
    { label: 'Sage', value: '#c9e0c4' },
    { label: 'Sand', value: '#e8d3b5' },
    { label: 'Clay', value: '#e0c4c4' },
    { label: 'Lilac', value: '#d8c4e0' },
  ];
  return (
    <ColorPicker
      swatches={swatches}
      value={value}
      onChange={setValue}
      allowNone
      aria-label="Board color"
    />
  );
}

function SuggestionInputDemo() {
  const [value, setValue] = useState('ban');
  const options = ['Bananas', 'Banana bread mix']
    .filter((label) => label.toLowerCase().includes(value.trim().toLowerCase()))
    .map((label, i) => ({ id: String(i), label }));
  return (
    <SuggestionInput
      value={value}
      onChange={setValue}
      options={value.trim() ? options : []}
      onSelect={(o) => setValue(o.label)}
      placeholder="Add an item…"
      aria-label="Add an item"
      createLabel={(v) => `Add "${v}" as a new item`}
      onCreate={setValue}
    />
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function OverviewPage() {
  return (
    <div
      style={{
        fontFamily: ff,
        background: 'var(--sv-color-surface)',
        minHeight: '100vh',
        color: 'var(--sv-color-text-primary)',
      }}
    >
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <div
        style={{
          padding: 'var(--sv-space-10) var(--sv-space-8)',
          borderBottom: '1px solid var(--sv-color-border)',
          background: 'var(--sv-color-surface-sunken)',
        }}
      >
        <div style={{ maxWidth: 800, margin: '0 auto' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--sv-space-3)',
              marginBottom: 'var(--sv-space-4)',
            }}
          >
            <Pill>@sovereignfs/ui</Pill>
            <Pill>v1.x</Pill>
          </div>
          <Heading level={1}>Sovereign Design System</Heading>
          <p
            style={{
              fontSize: 'var(--sv-font-size-lg)',
              color: 'var(--sv-color-text-muted)',
              marginTop: 'var(--sv-space-3)',
              maxWidth: 600,
              lineHeight: 1.5,
            }}
          >
            The component library and token system for building Sovereign plugins. Everything here
            is the public contract — available to every plugin developer, stable across minor
            versions.
          </p>
          <div
            style={{
              marginTop: 'var(--sv-space-5)',
              padding: 'var(--sv-space-4)',
              background: 'var(--sv-color-surface)',
              border: '1px solid var(--sv-color-border)',
              borderRadius: 'var(--sv-radius-lg)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--sv-space-2)',
            }}
          >
            <p
              style={{
                fontFamily: ffm,
                fontSize: 'var(--sv-font-size-xs)',
                color: 'var(--sv-color-text-muted)',
                margin: 0,
              }}
            >
              Three things to remember:
            </p>
            <ul
              style={{
                margin: 0,
                paddingLeft: 'var(--sv-space-5)',
                color: 'var(--sv-color-text-primary)',
                fontSize: 'var(--sv-font-size-sm)',
                lineHeight: 1.8,
              }}
            >
              <li>
                Import components from <code style={{ fontFamily: ffm }}>@sovereignfs/ui</code>
              </li>
              <li>
                Use <code style={{ fontFamily: ffm }}>--sv-*</code> semantic tokens in your CSS —
                they are injected globally by the runtime shell, no import needed
              </li>
              <li>Never hardcode hex values or reference primitive tokens directly</li>
            </ul>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 800, margin: '0 auto', padding: 'var(--sv-space-8)' }}>
        {/* ── Quick Start ───────────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader
            title="Quick start"
            subtitle="Everything you need to build a Sovereign plugin UI."
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sv-space-4)' }}>
            <div>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  marginBottom: 'var(--sv-space-2)',
                }}
              >
                Import typed React components:
              </p>
              <Code>{`import { Button, Badge, Input, Icon, Toggle, Tabs } from '@sovereignfs/ui';`}</Code>
            </div>
            <div>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  marginBottom: 'var(--sv-space-2)',
                }}
              >
                Reference semantic tokens directly in plugin CSS — no import required:
              </p>
              <Code>{`.my-card {
  background: var(--sv-color-surface);
  border: 1px solid var(--sv-color-border);
  border-radius: var(--sv-radius-lg);
  padding: var(--sv-space-4);
  box-shadow: var(--sv-shadow-card);
  font-family: var(--sv-font-family);
  color: var(--sv-color-text-primary);
}`}</Code>
            </div>
          </div>
        </section>

        {/* ── Token Architecture ────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader
            title="Token architecture"
            subtitle="Two layers — only the semantic layer is a public API."
          />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr auto 1fr',
              gap: 'var(--sv-space-3)',
              alignItems: 'center',
              marginBottom: 'var(--sv-space-6)',
            }}
          >
            {[
              {
                label: 'Primitives',
                sub: '--sv-grey-900\n--sv-red-100\n--sv-space-4',
                note: 'Internal only. Raw scale values.',
                muted: true,
              },
            ].map((b) => (
              <div
                key={b.label}
                style={{
                  border: `1px solid ${b.muted ? 'var(--sv-color-border)' : 'var(--sv-color-accent)'}`,
                  borderRadius: 'var(--sv-radius-lg)',
                  padding: 'var(--sv-space-4)',
                  opacity: b.muted ? 0.6 : 1,
                }}
              >
                <p
                  style={{
                    fontSize: 'var(--sv-font-size-sm)',
                    fontWeight: 600,
                    margin: '0 0 6px',
                    color: 'var(--sv-color-text-primary)',
                  }}
                >
                  {b.label}
                </p>
                <pre
                  style={{
                    fontFamily: ffm,
                    fontSize: '0.6875rem',
                    color: 'var(--sv-color-text-muted)',
                    margin: 0,
                    whiteSpace: 'pre',
                  }}
                >
                  {b.sub}
                </pre>
                <p
                  style={{
                    fontSize: 'var(--sv-font-size-caption)',
                    color: 'var(--sv-color-text-muted)',
                    margin: '8px 0 0',
                  }}
                >
                  {b.note}
                </p>
              </div>
            ))}
            <div style={{ textAlign: 'center', color: 'var(--sv-color-text-muted)', fontSize: 24 }}>
              →
            </div>
            <div
              style={{
                border: '2px solid var(--sv-color-accent)',
                borderRadius: 'var(--sv-radius-lg)',
                padding: 'var(--sv-space-4)',
              }}
            >
              <p
                style={{
                  fontSize: 'var(--sv-font-size-sm)',
                  fontWeight: 600,
                  margin: '0 0 6px',
                  color: 'var(--sv-color-text-primary)',
                }}
              >
                Semantic tokens ✓
              </p>
              <pre
                style={{
                  fontFamily: ffm,
                  fontSize: '0.6875rem',
                  color: 'var(--sv-color-text-muted)',
                  margin: 0,
                  whiteSpace: 'pre',
                }}
              >
                {'--sv-color-surface\n--sv-color-error-text\n--sv-radius-lg'}
              </pre>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  margin: '8px 0 0',
                }}
              >
                Plugin public API. Theme-aware.
              </p>
            </div>
            <div style={{ textAlign: 'center', color: 'var(--sv-color-text-muted)', fontSize: 24 }}>
              →
            </div>
            <div
              style={{
                border: '2px solid var(--sv-color-accent)',
                borderRadius: 'var(--sv-radius-lg)',
                padding: 'var(--sv-space-4)',
              }}
            >
              <p
                style={{
                  fontSize: 'var(--sv-font-size-sm)',
                  fontWeight: 600,
                  margin: '0 0 6px',
                  color: 'var(--sv-color-text-primary)',
                }}
              >
                Components ✓
              </p>
              <pre
                style={{
                  fontFamily: ffm,
                  fontSize: '0.6875rem',
                  color: 'var(--sv-color-text-muted)',
                  margin: 0,
                  whiteSpace: 'pre',
                }}
              >
                {'<Button />\n<Badge />\n<Input />'}
              </pre>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  margin: '8px 0 0',
                }}
              >
                React, typed, RSC-safe.
              </p>
            </div>
          </div>
          <div
            style={{
              background: 'var(--sv-color-warning-surface)',
              border: '1px solid var(--sv-color-warning-border)',
              borderRadius: 'var(--sv-radius-md)',
              padding: 'var(--sv-space-3) var(--sv-space-4)',
              fontSize: 'var(--sv-font-size-sm)',
              color: 'var(--sv-color-warning-text)',
            }}
          >
            <strong>Never use primitive tokens in plugin code.</strong> Primitives like{' '}
            <code style={{ fontFamily: ffm }}>--sv-grey-900</code> or{' '}
            <code style={{ fontFamily: ffm }}>--sv-red-100</code> are fixed values — they do not
            swap with dark mode or instance theming. Only semantic tokens do.
          </div>
        </section>

        {/* ── Color System ─────────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader
            title="Color system"
            subtitle="Semantic groups — use the Themes toolbar above to compare light and dark."
          />
          {COLOR_GROUPS.map((g) => (
            <ColorGroup key={g.label} label={g.label} usage={g.usage} tokens={g.tokens} />
          ))}
        </section>

        {/* ── Typography ───────────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader
            title="Typography"
            subtitle="Hanken Grotesk (body) · JetBrains Mono (code) — fallback stacks apply when web fonts are not loaded."
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 'var(--sv-space-6)',
              marginBottom: 'var(--sv-space-6)',
            }}
          >
            <div>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  marginBottom: 'var(--sv-space-2)',
                }}
              >
                Body — var(--sv-font-family)
              </p>
              <p
                style={{
                  fontFamily: ff,
                  fontSize: 'var(--sv-font-size-lg)',
                  color: 'var(--sv-color-text-primary)',
                  margin: 0,
                }}
              >
                The quick brown fox
              </p>
              <p
                style={{
                  fontFamily: ff,
                  fontSize: 'var(--sv-font-size-sm)',
                  color: 'var(--sv-color-text-muted)',
                  margin: '4px 0 0',
                }}
              >
                ABCDEFGHIJKLMNOPQRSTUVWXYZ
              </p>
            </div>
            <div>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  marginBottom: 'var(--sv-space-2)',
                }}
              >
                Mono — var(--sv-font-family-mono)
              </p>
              <p
                style={{
                  fontFamily: ffm,
                  fontSize: 'var(--sv-font-size-lg)',
                  color: 'var(--sv-color-text-primary)',
                  margin: 0,
                }}
              >
                const x = 42;
              </p>
              <p
                style={{
                  fontFamily: ffm,
                  fontSize: 'var(--sv-font-size-sm)',
                  color: 'var(--sv-color-text-muted)',
                  margin: '4px 0 0',
                }}
              >
                --sv-font-family-mono
              </p>
            </div>
          </div>

          <div
            style={{
              border: '1px solid var(--sv-color-border)',
              borderRadius: 'var(--sv-radius-lg)',
              overflow: 'hidden',
            }}
          >
            {TYPE_SCALE.map((t, i) => (
              <div
                key={t.token}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 'var(--sv-space-4)',
                  padding: 'var(--sv-space-3) var(--sv-space-4)',
                  borderBottom:
                    i < TYPE_SCALE.length - 1 ? '1px solid var(--sv-color-border)' : 'none',
                  background:
                    i % 2 === 0 ? 'var(--sv-color-surface)' : 'var(--sv-color-surface-sunken)',
                }}
              >
                <span
                  style={{
                    fontSize: `var(${t.token})`,
                    color: 'var(--sv-color-text-primary)',
                    lineHeight: 1.2,
                    minWidth: 160,
                  }}
                >
                  {t.label}
                </span>
                <code
                  style={{
                    fontFamily: ffm,
                    fontSize: '0.6875rem',
                    color: 'var(--sv-color-text-muted)',
                    flexShrink: 0,
                  }}
                >
                  {t.token}
                </code>
                <span
                  style={{
                    fontSize: 'var(--sv-font-size-caption)',
                    color: 'var(--sv-color-text-muted)',
                    marginLeft: 'auto',
                  }}
                >
                  {t.note}
                </span>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 'var(--sv-space-4)' }}>
            <p
              style={{
                fontSize: 'var(--sv-font-size-caption)',
                color: 'var(--sv-color-text-muted)',
                marginBottom: 'var(--sv-space-2)',
              }}
            >
              Font weight tokens:
            </p>
            <Code>{`font-weight: var(--sv-font-weight-regular);   /* 400 */
font-weight: var(--sv-font-weight-medium);    /* 500 */
font-weight: var(--sv-font-weight-semibold);  /* 600 */
font-weight: var(--sv-font-weight-bold);      /* 700 */`}</Code>
          </div>

          <div style={{ marginTop: 'var(--sv-space-4)' }}>
            <p
              style={{
                fontSize: 'var(--sv-font-size-caption)',
                color: 'var(--sv-color-text-muted)',
              }}
            >
              Every size above is rem-based, so the whole scale responds to the in-app text-size
              control (Account → Preferences → Appearance, task 10.2), which sets{' '}
              <code>[data-text-size]</code> on <code>&lt;html&gt;</code> to override{' '}
              <code>--sv-text-size-scale</code> — see the &quot;Text-size presets&quot; section of
              the Token Gallery.
            </p>
          </div>
        </section>

        {/* ── Spacing & Radius ─────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader title="Spacing & radius" subtitle="4px base grid." />
          <div
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sv-space-8)' }}
          >
            {/* Spacing */}
            <div>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  marginBottom: 'var(--sv-space-3)',
                }}
              >
                Spacing (--sv-space-*)
              </p>
              {(
                [
                  '--sv-space-1',
                  '--sv-space-2',
                  '--sv-space-3',
                  '--sv-space-4',
                  '--sv-space-5',
                  '--sv-space-6',
                  '--sv-space-8',
                  '--sv-space-10',
                  '--sv-space-12',
                  '--sv-space-16',
                ] as const
              ).map((t) => (
                <div
                  key={t}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}
                >
                  <div
                    style={{
                      width: `var(${t})`,
                      minWidth: 4,
                      height: 10,
                      background: 'var(--sv-color-accent)',
                      borderRadius: 2,
                      flexShrink: 0,
                    }}
                  />
                  <code
                    style={{
                      fontFamily: ffm,
                      fontSize: '0.6875rem',
                      color: 'var(--sv-color-text-muted)',
                    }}
                  >
                    {t}
                  </code>
                </div>
              ))}
            </div>
            {/* Radius */}
            <div>
              <p
                style={{
                  fontSize: 'var(--sv-font-size-caption)',
                  color: 'var(--sv-color-text-muted)',
                  marginBottom: 'var(--sv-space-3)',
                }}
              >
                Border radius (--sv-radius-*)
              </p>
              {(
                [
                  '--sv-radius-sm',
                  '--sv-radius-md',
                  '--sv-radius-lg',
                  '--sv-radius-xl',
                  '--sv-radius-2xl',
                  '--sv-radius-3xl',
                  '--sv-radius-full',
                ] as const
              ).map((t) => (
                <div
                  key={t}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 24,
                      background: 'var(--sv-color-accent)',
                      borderRadius: `var(${t})`,
                      flexShrink: 0,
                    }}
                  />
                  <code
                    style={{
                      fontFamily: ffm,
                      fontSize: '0.6875rem',
                      color: 'var(--sv-color-text-muted)',
                    }}
                  >
                    {t}
                  </code>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Shadows ──────────────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader title="Elevation & shadows" subtitle="Four levels, dark-mode adjusted." />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 'var(--sv-space-5)',
            }}
          >
            {(
              [
                '--sv-shadow-card',
                '--sv-shadow-hover',
                '--sv-shadow-popover',
                '--sv-shadow-overlay',
              ] as const
            ).map((t) => (
              <div
                key={t}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}
              >
                <div
                  style={{
                    width: 64,
                    height: 40,
                    background: 'var(--sv-color-surface-raised)',
                    boxShadow: `var(${t})`,
                    borderRadius: 'var(--sv-radius-md)',
                  }}
                />
                <code
                  style={{
                    fontFamily: ffm,
                    fontSize: '0.6875rem',
                    color: 'var(--sv-color-text-muted)',
                    textAlign: 'center',
                  }}
                >
                  {t.replace('--sv-shadow-', '')}
                </code>
              </div>
            ))}
          </div>
        </section>

        {/* ── Component Gallery ─────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader
            title="Component gallery"
            subtitle="All 83 components — click each story in the sidebar for the full API, variants, and controls."
          />

          <div style={{ marginBottom: 'var(--sv-space-6)' }}>
            <SystemBanner variant="info">
              All components reference <code style={{ fontFamily: ffm }}>--sv-*</code> tokens
              internally — they automatically adapt to dark mode and instance theming without any
              extra configuration.
            </SystemBanner>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
              gap: 'var(--sv-space-5)',
            }}
          >
            {/* Button */}
            <ComponentCard
              name="Button"
              importLine="import { Button } from '@sovereignfs/ui';"
              usage="Primary interactive control. Four variants: primary, secondary, ghost, destructive. Three sizes: lg, md (default), sm. loading disables the button, sets aria-busy, and shows a spinner. 44px min-height under (pointer: coarse); hover behind (hover: hover)."
            >
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive" size="sm">
                Delete
              </Button>
              <Button size="lg">Large</Button>
              <Button loading>Saving…</Button>
            </ComponentCard>

            {/* Badge */}
            <ComponentCard
              name="Badge"
              importLine="import { Badge } from '@sovereignfs/ui';"
              usage="Compact label for roles (role), lifecycle states (status), and type/version tags (mono). xs/sm/md/lg sizes; ALL CAPS by default, or uppercase={false} for title case. RSC-safe."
            >
              <Badge variant="role">Admin</Badge>
              <Badge variant="status" status="active">
                Active
              </Badge>
              <Badge variant="status" status="invited">
                Invited
              </Badge>
              <Badge variant="mono">v1.2.0</Badge>
              <Badge variant="role" size="lg" uppercase={false}>
                Owner
              </Badge>
              <Badge variant="status" status="active" size="xs">
                Connected
              </Badge>
            </ComponentCard>

            {/* StatusBadge */}
            <ComponentCard
              name="StatusBadge"
              importLine="import { StatusBadge } from '@sovereignfs/ui';"
              usage="Inline status indicator for editor sync, draft, conflict, and delete-pending states. RSC-safe."
            >
              <StatusBadge status="draft" />
              <StatusBadge status="synced" />
              <StatusBadge status="conflict" />
              <StatusBadge status="pending-delete" />
            </ComponentCard>

            {/* BalanceChip */}
            <ComponentCard
              name="BalanceChip"
              importLine="import { BalanceChip } from '@sovereignfs/ui';"
              usage="Inline net-balance indicator — green when owed to them, red when they owe, neutral when settled. Not tied to expense-splitting specifically."
            >
              <BalanceChip amountCents={2500} currency="USD" />
              <BalanceChip amountCents={-1350} currency="USD" />
              <BalanceChip amountCents={0} currency="USD" />
            </ComponentCard>

            {/* Input */}
            <ComponentCard
              name="Input"
              importLine="import { Input } from '@sovereignfs/ui';"
              usage="Primitive text field. No label built-in — always pair with <label> for accessibility. Forwards all native input props."
            >
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Input placeholder="Email address" type="email" style={{ width: '100%' }} />
                <Input placeholder="Disabled" disabled style={{ width: '100%' }} />
              </div>
            </ComponentCard>

            {/* CurrencyInput */}
            <ComponentCard
              name="CurrencyInput"
              importLine="import { CurrencyInput } from '@sovereignfs/ui';"
              usage="Decimal amount entry that reports its value as integer cents. Preserves in-progress typing instead of reformatting on every keystroke."
            >
              <CurrencyInputDemo />
            </ComponentCard>

            {/* TagInput */}
            <ComponentCard
              name="TagInput"
              importLine="import { TagInput } from '@sovereignfs/ui';"
              usage="Controlled multi-value input for tags and frontmatter arrays. Enter/comma adds, Backspace removes, paste can split multiple tags."
            >
              <TagInputDemo />
            </ComponentCard>

            {/* SuggestionInput */}
            <ComponentCard
              name="SuggestionInput"
              importLine="import { SuggestionInput } from '@sovereignfs/ui';"
              usage="Text field with an anchored, keyboard-navigable async suggestion list, plus an optional trailing 'create new' row. Built on Popover."
            >
              <div style={{ width: '100%' }}>
                <SuggestionInputDemo />
              </div>
            </ComponentCard>

            {/* IconPicker */}
            <ComponentCard
              name="IconPicker"
              importLine="import { IconPicker } from '@sovereignfs/ui';"
              usage="Trigger button + Popover grid for a curated, bounded icon set (e.g. a plugin's category icons) — not the full icon library."
            >
              <IconPickerDemo />
            </ComponentCard>

            {/* ColorPicker */}
            <ComponentCard
              name="ColorPicker"
              importLine="import { ColorPicker } from '@sovereignfs/ui';"
              usage="Curated swatch suggestions plus a native color-input trigger for picking any color — not just the curated set."
            >
              <ColorPickerDemo />
            </ComponentCard>

            {/* QuantityStepper */}
            <ComponentCard
              name="QuantityStepper"
              importLine="import { QuantityStepper } from '@sovereignfs/ui';"
              usage="Numeric input with +/- buttons and an optional read-only unit suffix. Supports fractional step values (e.g. 0.5 kg)."
            >
              <QuantityStepperDemo />
            </ComponentCard>

            {/* Select */}
            <ComponentCard
              name="Select"
              importLine="import { Select } from '@sovereignfs/ui';"
              usage="Styled native <select> — same visual language as Input. Preserves native picker on mobile. RSC-safe."
            >
              <div style={{ width: '100%' }}>
                <Select defaultValue="admin" style={{ width: '100%' }}>
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                  <option value="owner">Owner</option>
                </Select>
              </div>
            </ComponentCard>

            {/* Toggle */}
            <ComponentCard
              name="Toggle"
              importLine="import { Toggle } from '@sovereignfs/ui';"
              usage="38×22px binary switch. Renders as role='switch' for screen reader support. aria-label is required."
            >
              <ToggleDemo />
              <span
                style={{
                  fontFamily: ff,
                  fontSize: 'var(--sv-font-size-sm)',
                  color: 'var(--sv-color-text-muted)',
                }}
              >
                Click to toggle
              </span>
            </ComponentCard>

            {/* ButtonLink */}
            <ComponentCard
              name="ButtonLink"
              importLine="import { ButtonLink } from '@sovereignfs/ui';"
              usage="A link that looks like a Button, for an action that goes to another page. Pass renderLink to use a router's link."
            >
              <ButtonLink href="#add">Add an app</ButtonLink>
              <ButtonLink href="#back" variant="secondary">
                Back to apps
              </ButtonLink>
            </ComponentCard>

            {/* CopyButton */}
            <ComponentCard
              name="CopyButton"
              importLine="import { CopyButton } from '@sovereignfs/ui';"
              usage="Copies text to the clipboard and says so. Says plainly when the browser refuses, instead of pretending."
            >
              <CopyButton text="https://core.sovereign.local/invite/abc123" label="Copy link" />
            </ComponentCard>

            {/* QrCode */}
            <ComponentCard
              name="QrCode"
              importLine="import { QrCode } from '@sovereignfs/ui';"
              usage="Draws a QR code from its module matrix, black on white in every theme. The encoder is the caller's."
            >
              <QrCode modules={DEMO_QR} label="Example QR code" />
            </ComponentCard>

            {/* SegmentedControl */}
            <ComponentCard
              name="SegmentedControl"
              importLine="import { SegmentedControl } from '@sovereignfs/ui';"
              usage="Pill-based 2–3 option picker for inline use (role selector, theme switcher). Renders as role='radiogroup'."
            >
              <SegmentedDemo />
            </ComponentCard>

            {/* SplitMethodSelector */}
            <ComponentCard
              name="SplitMethodSelector"
              importLine="import { SplitMethodSelector } from '@sovereignfs/ui';"
              usage="The four-way Equal/Amount/Percentage/Shares picker shared by any cost-splitting plugin. A thin SegmentedControl preset."
            >
              <SplitMethodSelectorDemo />
            </ComponentCard>

            {/* Tabs */}
            <ComponentCard
              name="Tabs"
              importLine="import { Tabs } from '@sovereignfs/ui';"
              usage="Underline tab nav. Stateless — caller owns value + onChange. Scrolls horizontally on mobile."
            >
              <TabsDemo />
            </ComponentCard>

            {/* Icon */}
            <ComponentCard
              name="Icon"
              importLine="import { Icon } from '@sovereignfs/ui';"
              usage="SVG icon primitive. 96 bundled icons. Decorative: aria-hidden. Meaningful: aria-label. Three sizes: sm, md, lg."
            >
              {(
                [
                  'house',
                  'settings',
                  'bell',
                  'user',
                  'shield',
                  'mail',
                  'search',
                  'plus',
                  'trash-2',
                  'external-link',
                ] as const
              ).map((n) => (
                <Icon key={n} name={n} size="md" aria-hidden />
              ))}
            </ComponentCard>

            {/* Dialog */}
            <ComponentCard
              name="Dialog"
              importLine="import { Dialog } from '@sovereignfs/ui';"
              usage="Modal surface (scrim + panel). Esc, scrim-click, focus trap. Sizes: sm, md, lg, full. Mobile renders fullscreen."
            >
              <DialogDemo />
            </ComponentCard>

            {/* Drawer */}
            <ComponentCard
              name="Drawer"
              importLine="import { Drawer } from '@sovereignfs/ui';"
              usage="Bottom-sheet panel. Esc, scrim-click, or swipe-down on the built-in grab handle to dismiss. snapHeight: 'content' (default, capped 80dvh) or 'half' (fixed 50dvh). Respects safe-area-inset-bottom."
            >
              <DrawerDemo />
            </ComponentCard>

            {/* OverlayHeader */}
            <ComponentCard
              name="OverlayHeader"
              importLine="import { OverlayHeader } from '@sovereignfs/ui';"
              usage="Shared fixed secondary header for Dialog's mobile mode, Sheet, and Drawer: title + close, optional back button, trailing action, and a second row for tab strips."
            >
              <OverlayHeaderDemo />
            </ComponentCard>

            {/* Sheet */}
            <ComponentCard
              name="Sheet"
              importLine="import { Sheet } from '@sovereignfs/ui';"
              usage="Full-page overlay filling a plugin's content area between the shell header and footer — for detail views (task detail, list edit). No desktop equivalent; a desktop layout shows the same content inline instead."
            >
              <SheetDemo />
            </ComponentCard>

            {/* ConfirmDialog */}
            <ComponentCard
              name="ConfirmDialog"
              importLine="import { ConfirmDialog } from '@sovereignfs/ui';"
              usage="Small, content-sized confirm/cancel prompt. Same presentation on desktop and mobile — not a full-screen sheet. destructive for a solid red confirm action; pending + error for an async onConfirm."
            >
              <ConfirmDialogDemo />
            </ComponentCard>

            {/* FormDialog */}
            <ComponentCard
              name="FormDialog"
              importLine="import { FormDialog } from '@sovereignfs/ui';"
              usage="Small dialog to fill in and send, such as New list or Rename: a title, the fields, Cancel beside the main button. Starts in the first field; the same card on a phone. pending + error for work that can fail."
            >
              <FormDialogDemo />
            </ComponentCard>

            {/* ExportPanel */}
            <ComponentCard
              name="ExportPanel"
              importLine="import { ExportPanel } from '@sovereignfs/ui';"
              usage="Taking an export and downloading it once, for an operator's export or a person's: the password asked again, a confirmation, the state while it is made, and a download that works once. The consumer gives onStart (with the password typed), downloadAction and onRefresh."
            >
              <ExportPanel
                status={{
                  state: 'ready',
                  id: 'demo',
                  size: 7_340_032,
                  until: Date.UTC(2026, 10, 20, 11, 0),
                  here: true,
                }}
                onStart={async () => ({ ok: true })}
                downloadAction={() => '#'}
                confirmTitle="Download your data?"
                confirmMessage="Ready to download once, within the hour."
                startLabel="Get my data"
              />
            </ComponentCard>

            {/* Popover */}
            <ComponentCard
              name="Popover"
              importLine="import { Popover } from '@sovereignfs/ui';"
              usage="Floating panel anchored below a trigger. Non-modal. Closes on outside click or Escape. Left or right aligned."
            >
              <PopoverDemo />
            </ComponentCard>

            {/* Menu */}
            <ComponentCard
              name="Menu"
              importLine="import { Menu } from '@sovereignfs/ui';"
              usage="Adaptive action menu: Popover on desktop, Drawer on mobile. Same items list renders in both — for '⋯' row/list actions. Entries can be a plain item, a { type: 'label' } section heading, a { type: 'separator' } divider, or a checkable item (pass checked on every item in the group) for a mutually-exclusive set like sort order."
            >
              <MenuDemo />
            </ComponentCard>

            {/* MenuEntries */}
            <ComponentCard
              name="MenuEntries"
              importLine="import { MenuEntries } from '@sovereignfs/ui';"
              usage='The <ul role="menu"> item list itself, factored out of Menu so other adaptive-surface components (ContextMenu, Menubar) can render the exact same items/destructive/checked/icon markup inside their own positioning shell instead of re-deriving it. No panel chrome of its own — the background/border/shadow around it belongs to whichever surface hosts it.'
            >
              <MenuEntriesDemo />
            </ComponentCard>

            {/* Calendar */}
            <ComponentCard
              name="Calendar"
              importLine="import { Calendar } from '@sovereignfs/ui';"
              usage="Keyboard-navigable month grid. Date-only (no time/range yet). Arrow keys, Home/End, PageUp/PageDown, Enter/Space to select."
            >
              <CalendarDemo />
            </ComponentCard>

            {/* DatePicker */}
            <ComponentCard
              name="DatePicker"
              importLine="import { DatePicker } from '@sovereignfs/ui';"
              usage="Form field pairing a trigger with Calendar: Popover on desktop, Drawer on mobile. Built-in trigger, unlike Menu's caller-supplied one."
            >
              <DatePickerDemo />
            </ComponentCard>

            {/* SystemBanner */}
            <ComponentCard
              name="SystemBanner"
              importLine="import { SystemBanner } from '@sovereignfs/ui';"
              usage="Full-width sticky strip for platform-level notices. Three variants: info, warning, error. Dismissible optional."
            >
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <SystemBanner variant="info">Read-only mode during migration.</SystemBanner>
                <SystemBanner variant="warning">License expires in 7 days.</SystemBanner>
                <SystemBanner variant="error">Maintenance mode active.</SystemBanner>
              </div>
            </ComponentCard>

            {/* InstallPrompt */}
            <ComponentCard
              name="InstallPrompt"
              importLine="import { InstallPrompt } from '@sovereignfs/ui';"
              usage="Offers to install the site as an app where the device allows it: the browser's prompt, or words for iPhone Safari. Renders nothing installed or once dismissed."
            >
              <div style={{ width: '100%' }}>
                <InstallHint
                  appName="Sovereign"
                  kind="prompt"
                  onInstall={() => undefined}
                  onDismiss={() => undefined}
                />
              </div>
            </ComponentCard>

            {/* UpdateNotice */}
            <ComponentCard
              name="UpdateNotice"
              importLine="import { UpdateNotice } from '@sovereignfs/ui';"
              usage="A quiet notice that a new version is ready; Reload takes it. Fixed at the bottom of the window; shown while a service worker waits."
            >
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 64,
                  transform: 'translateZ(0)',
                }}
              >
                <UpdateNotice appName="Sovereign" onReload={() => undefined} />
              </div>
            </ComponentCard>

            {/* PushControl */}
            <ComponentCard
              name="PushControl"
              importLine="import { PushControl } from '@sovereignfs/ui';"
              usage="Notifications on this device, for an app's settings: why a device can't have them, or one switch. State and actions from usePush in @sovereignfs/pwa/client."
            >
              <div style={{ display: 'grid', gap: 16, width: '100%', maxWidth: 420 }}>
                <PushControl
                  appName="Tasks"
                  state="on"
                  onTurnOn={() => undefined}
                  onTurnOff={() => undefined}
                />
                <PushControl
                  appName="Tasks"
                  state="install-first"
                  onTurnOn={() => undefined}
                  onTurnOff={() => undefined}
                />
              </div>
            </ComponentCard>

            {/* DeviceVaultSetup, DeviceVaultUnlock, DeviceVaultControl */}
            <ComponentCard
              name="DeviceVaultSetup"
              importLine="import { DeviceVaultSetup } from '@sovereignfs/ui';"
              usage="Lock an app on this device: the passphrase that is the way back in, and whether to also open with the device's passkey. Takes the input and calls onCreate; the vault is useDeviceVault in @sovereignfs/pwa/client."
            >
              <div style={{ width: '100%', maxWidth: 420 }}>
                <DeviceVaultSetup appName="Notes" onCreate={() => undefined} />
              </div>
            </ComponentCard>
            <ComponentCard
              name="DeviceVaultUnlock"
              importLine="import { DeviceVaultUnlock } from '@sovereignfs/ui';"
              usage="A locked app: an Unlock button for the passkey (a browser asks for one only after a tap) and Use your passphrase."
            >
              <div style={{ width: '100%', maxWidth: 420 }}>
                <DeviceVaultUnlock
                  appName="Notes"
                  passkeyAvailable
                  onUnlockWithPasskey={() => undefined}
                  onUnlockWithPassphrase={() => undefined}
                />
              </div>
            </ComponentCard>
            <ComponentCard
              name="DeviceVaultOffer"
              importLine="import { DeviceVaultOffer } from '@sovereignfs/ui';"
              usage="Offered once the vault is open with only a passphrase: open with this device's passkey next time. Asks for the passphrase once more; says why a passkey was not added."
            >
              <div style={{ width: '100%', maxWidth: 420 }}>
                <DeviceVaultOffer
                  appName="Notes"
                  onAdd={() => undefined}
                  onSkip={() => undefined}
                />
              </div>
            </ComponentCard>
            <ComponentCard
              name="DeviceVaultControl"
              importLine="import { DeviceVaultControl } from '@sovereignfs/ui';"
              usage="Lock on this device, for an app's settings: the passkeys that open it, add a passkey, change the passphrase, lock now, erase. Each change asks the person to prove it again."
            >
              <div style={{ width: '100%', maxWidth: 420 }}>
                <DeviceVaultControl
                  appName="Notes"
                  passkeys={[{ id: 'a', name: 'iPhone', addedAt: Date.UTC(2026, 10, 20) }]}
                  onAddPasskey={() => undefined}
                  onRemovePasskey={() => undefined}
                  onChangePassphrase={() => undefined}
                  onLockNow={() => undefined}
                  onErase={() => undefined}
                />
              </div>
            </ComponentCard>

            {/* Barcode */}
            <ComponentCard
              name="Barcode"
              importLine="import { Barcode } from '@sovereignfs/ui';"
              usage="A linear barcode (EAN-13, EAN-8, UPC-A, Code 128, Code 39) as an SVG, black on white in every theme, scaled to its width. No dependency, no request."
            >
              <div style={{ width: 260 }}>
                <Barcode format="ean13" value="4006381333931" label="Example barcode" />
              </div>
            </ComponentCard>

            {/* AppFrame */}
            <ComponentCard
              name="AppFrame"
              importLine="import { AppFrame } from '@sovereignfs/ui';"
              usage="The frame of an app's signed-in page: Header with the app's brand, AppSidebar, the content and a right column; on a phone MobileHeader, MobileFooter and a Drawer with the same blocks. It fills the viewport, so it is shown in its own story (Components/AppFrame)."
            >
              <p style={{ margin: 0, color: 'var(--sv-color-text-muted)' }}>
                Fills the viewport: see Components/AppFrame.
              </p>
            </ComponentCard>

            {/* AppSidebar */}
            <ComponentCard
              name="AppSidebar"
              importLine="import { AppSidebar, useAppSidebar } from '@sovereignfs/ui';"
              usage="The sidebar every app has: full, a rail of icons or hidden, kept on the device per app. Blocks of rows with an optional heading, an icon in a colour, a count and a trailing + New row."
            >
              <div style={{ display: 'flex', height: 280 }}>
                <AppSidebar
                  aria-label="Example app"
                  state="full"
                  blocks={[
                    {
                      id: 'places',
                      items: [
                        { id: 'home', label: 'Home', icon: 'house', href: '#', active: true },
                      ],
                    },
                    {
                      id: 'lists',
                      heading: 'My lists',
                      items: [
                        { id: 'a', label: 'Groceries', icon: 'shopping-cart', count: 4, href: '#' },
                        { id: 'b', label: 'Hardware', icon: 'hammer', href: '#' },
                      ],
                      action: { label: 'New list', onClick: () => undefined },
                    },
                  ]}
                />
              </div>
            </ComponentCard>

            {/* SettingsDialog */}
            <ComponentCard
              name="SettingsDialog"
              importLine="import { SettingsDialog } from '@sovereignfs/ui';"
              usage="Settings as one dialog with a side navigation, controlled (active, onSelect) so that each section has an address. Sections in groups, an optional search; on a phone, the sections then one with a back arrow."
            >
              <SettingsDialogExample />
            </ComponentCard>

            {/* Toast */}
            <ComponentCard
              name="Toast"
              importLine="import { ToastProvider, useToast } from '@sovereignfs/ui';"
              usage="Fixed top-right on desktop, bottom-center on mobile. Wrap app in ToastProvider; call useToast().show() imperatively. Six categories."
            >
              <ToastProvider>
                <ToastDemo />
              </ToastProvider>
            </ComponentCard>

            {/* Card */}
            <ComponentCard
              name="Card"
              importLine="import { Card } from '@sovereignfs/ui';"
              usage="Surface container with border, shadow, and padding. Use as='article' or 'li' for semantics. Add interactive for hover/focus styles on clickable cards."
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                <Card padding="sm">Small padding card</Card>
                <Card padding="md" interactive>
                  Interactive card — hover me
                </Card>
              </div>
            </ComponentCard>

            {/* AppTile */}
            <ComponentCard
              name="AppTile"
              importLine="import { AppTile, CardTileGrid } from '@sovereignfs/ui';"
              usage="One app in a grid: a rounded icon box, the name, a line about it and, beneath a divider, what kind of app it is. The whole tile is a link when href is given. Lay tiles out with CardTileGrid."
            >
              <CardTileGrid minTileWidth={220}>
                <AppTile
                  href="#"
                  name="Console"
                  description="Run this instance"
                  icon={<Icon name="layout-dashboard" size="lg" aria-hidden={true} />}
                  tags={
                    <Badge variant="mono" size="sm" uppercase={false}>
                      platform
                    </Badge>
                  }
                />
                <AppTile
                  href="#"
                  name="Notes"
                  description="Journal on this server"
                  icon={<Icon name="notebook-pen" size="lg" aria-hidden={true} />}
                  tags={
                    <Badge variant="mono" size="sm" uppercase={false}>
                      sovereign
                    </Badge>
                  }
                />
              </CardTileGrid>
            </ComponentCard>

            {/* CardTile */}
            <ComponentCard
              name="CardTile"
              importLine="import { CardTile, CardTileGrid, NewCardTile } from '@sovereignfs/ui';"
              usage="A colored/iconed banner over a footer label, for a grid of navigable top-level entities (projects, boards). Card can't express this — its padding always wraps the whole box, with no bleed slot for a full-width banner. Not link-aware; wrap each tile in the host router's own link component. Pair with NewCardTile for the grid's 'add new' affordance. The icon variant below swaps the card chrome for a plain Finder-style icon + label, for entities that read as a single glyph + name (e.g. a folder)."
            >
              <CardTileGrid minTileWidth={140}>
                <CardTile banner={<Icon name="folder" size="lg" aria-hidden={true} />}>
                  Q4 Planning
                </CardTile>
                <CardTile bannerColor="#c7d8ff">Marketing site</CardTile>
                <NewCardTile label="New project" />
              </CardTileGrid>
              <div style={{ marginTop: 'var(--sv-space-4)' }}>
                <CardTileGrid dense minTileWidth={100}>
                  <CardTile
                    variant="icon"
                    banner={<Icon name="folder-closed" size="lg" aria-hidden={true} />}
                  >
                    Handbook
                  </CardTile>
                  <CardTile
                    variant="icon"
                    banner={<Icon name="folder-closed" size="lg" aria-hidden={true} />}
                  >
                    Q4 Planning
                  </CardTile>
                  <NewCardTile variant="icon" label="New" />
                </CardTileGrid>
              </div>
            </ComponentCard>

            {/* FormField */}
            <ComponentCard
              name="FormField"
              importLine="import { FormField } from '@sovereignfs/ui';"
              usage="Accessible label + input wrapper. The render-prop `children` receives field props (id, aria-describedby, aria-invalid) to spread onto the control, so hint/error text stays wired to it."
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
                <FormField label="Email" hint="We'll never share this." id="ov-email">
                  {(field) => <Input {...field} type="email" placeholder="you@sovereign.local" />}
                </FormField>
                <FormField label="Password" error="Must be 8+ characters." id="ov-pw">
                  {(field) => <Input {...field} type="password" />}
                </FormField>
              </div>
            </ComponentCard>

            {/* Textarea */}
            <ComponentCard
              name="Textarea"
              importLine="import { Textarea } from '@sovereignfs/ui';"
              usage="The primitive multi-line text field. Forwards all native textarea props. Pair with FormField or a <label> for accessibility."
            >
              <Textarea
                aria-label="Description"
                placeholder="Add a description…"
                style={{ width: '100%' }}
              />
            </ComponentCard>

            {/* CodeTextarea */}
            <ComponentCard
              name="CodeTextarea"
              importLine="import { CodeTextarea } from '@sovereignfs/ui';"
              usage="Monospace textarea for Markdown, YAML, JSON, and raw frontmatter editing. Pair with FormField for labels and validation."
            >
              <CodeTextarea
                aria-label="YAML source"
                defaultValue={'title: Release notes\ntags:\n  - launch'}
                rows={5}
                style={{ width: '100%' }}
              />
            </ComponentCard>

            {/* SourceEditor */}
            <ComponentCard
              name="SourceEditor"
              importLine="import { SourceEditor } from '@sovereignfs/ui';"
              usage="Plain text with Markdown or MDX colours, over a textarea, so editing is the browser's own. Every line keeps its own line break. Tab leaves the field; Ctrl or Cmd with ] and [ indents; Enter goes on with a list or a quote."
            >
              <SourceEditor
                aria-label="Markdown body"
                defaultValue={'## Notes\n\n- A [link](https://example.org)\n- Some `code`'}
                rows={5}
              />
            </ComponentCard>

            {/* CompareView */}
            <ComponentCard
              name="CompareView"
              importLine="import { CompareView } from '@sovereignfs/ui';"
              usage="Two texts side by side, the changed lines and words marked, one under the other on a phone. Unchanged stretches fold away. The comparison itself is in @sovereignfs/ui/text, for a server too."
            >
              <CompareView
                layout="stacked"
                before={'## Hours\nNine to five.\n'}
                after={'## Hours\nNine to six.\n'}
              />
            </ComponentCard>

            {/* MergeView */}
            <ComponentCard
              name="MergeView"
              importLine="import { MergeView } from '@sovereignfs/ui';"
              usage="A three-way merge of text for a person to resolve: one side's changes applied, each conflict waiting for a choice or a text written. The app is given the result once none is open."
            >
              <MergeView
                base="We open at nine."
                ours="We open at eight."
                theirs="We open at ten."
                labels={{ ours: 'your draft', theirs: 'the branch' }}
              />
            </ComponentCard>

            {/* MarkdownEditor */}
            <ComponentCard
              name="MarkdownEditor"
              importLine="import { MarkdownEditor } from '@sovereignfs/ui/markdown-editor';"
              usage="A rich view and a Markdown view of one text, switched at any time. What a person did not touch keeps its bytes; a text the rich view would change is read only there, with the reason. Image previews are the app's to give."
            >
              <MarkdownEditor
                aria-label="A short page"
                defaultValue={'## Hours\n\nOpen from **nine** to five.\n\n- Monday\n- Friday\n'}
              />
            </ComponentCard>

            {/* SplitPane */}
            <ComponentCard
              name="SplitPane"
              importLine="import { SplitPane } from '@sovereignfs/ui';"
              usage="Responsive editor/preview or list/detail layout. Desktop panes are resizable with pointer and keyboard controls; mobile stacks to one column."
            >
              <SplitPane
                defaultPrimarySize={44}
                primary={
                  <div
                    style={{
                      padding: 'var(--sv-space-3)',
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    # Draft
                  </div>
                }
                secondary={
                  <div
                    style={{
                      padding: 'var(--sv-space-3)',
                      fontFamily: ff,
                      fontSize: 'var(--sv-font-size-sm)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Draft preview
                  </div>
                }
              />
            </ComponentCard>

            {/* ThreeColumnLayout */}
            <ComponentCard
              name="ThreeColumnLayout"
              importLine="import { ThreeColumnLayout } from '@sovereignfs/ui';"
              usage="Sidebar + main + optional detail column, for list-app shells (Tasks, Shopper). Purely positional — pass 2 children for sidebar+main, or 3 for sidebar+main+detail; the third is simply omitted when nothing is selected."
            >
              <div style={{ width: '100%', height: '220px' }}>
                <ThreeColumnLayout sidebarWidth={120} detailWidth={140}>
                  <div
                    style={{
                      padding: 'var(--sv-space-3)',
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Sidebar
                  </div>
                  <div
                    style={{
                      padding: 'var(--sv-space-3)',
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Main
                  </div>
                  <div
                    style={{
                      padding: 'var(--sv-space-3)',
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Detail
                  </div>
                </ThreeColumnLayout>
              </div>
            </ComponentCard>

            {/* HeaderFooterLayout */}
            <ComponentCard
              name="HeaderFooterLayout"
              importLine="import { HeaderFooterLayout } from '@sovereignfs/ui';"
              usage="Header + main + optional footer, both fixed-height and independently optional; main always claims the remaining height. The vertical counterpart to ThreeColumnLayout."
            >
              <div style={{ width: '100%', height: '220px' }}>
                <HeaderFooterLayout
                  headerHeight={36}
                  footerHeight={36}
                  header={
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                        fontFamily: ffm,
                        fontSize: 'var(--sv-font-size-xs)',
                        color: 'var(--sv-color-text-primary)',
                      }}
                    >
                      Header
                    </div>
                  }
                  footer={
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                        fontFamily: ffm,
                        fontSize: 'var(--sv-font-size-xs)',
                        color: 'var(--sv-color-text-primary)',
                      }}
                    >
                      Footer
                    </div>
                  }
                >
                  <div
                    style={{
                      padding: 'var(--sv-space-3)',
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Main (scrolls)
                  </div>
                </HeaderFooterLayout>
              </div>
            </ComponentCard>

            {/* RootLayout */}
            <ComponentCard
              name="RootLayout"
              importLine="import { RootLayout } from '@sovereignfs/ui';"
              usage="The root-level layout a plugin's page tree sits in. variant='sidebar' is web-only (sidebar + main); variant='shell' is mobile-only (header + main + footer) — same children, different fork per breakpoint via ResponsiveSurface. Shown here: variant='header', identical on both breakpoints."
            >
              <div style={{ width: '100%', height: '160px' }}>
                <RootLayout variant="header" headerHeight={32}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      height: '100%',
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Header
                  </div>
                  <div
                    style={{
                      padding: 'var(--sv-space-3)',
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Main
                  </div>
                </RootLayout>
              </div>
            </ComponentCard>

            {/* PageLayout */}
            <ComponentCard
              name="PageLayout"
              importLine="import { PageLayout } from '@sovereignfs/ui';"
              usage="A single page's content area, nested inside RootLayout's main slot. No padding by default (opt in via padding, same scale as PageContainer). The optional header is page-specific — a board title/toolbar, not the app-level header."
            >
              <div
                style={{
                  width: '100%',
                  height: '160px',
                  border: '1px solid var(--sv-color-border)',
                }}
              >
                <PageLayout
                  padding="sm"
                  header={
                    <div
                      style={{
                        padding: 'var(--sv-space-2) var(--sv-space-3)',
                        borderBottom: '1px solid var(--sv-color-border)',
                        fontFamily: ffm,
                        fontSize: 'var(--sv-font-size-xs)',
                        fontWeight: 600,
                        color: 'var(--sv-color-text-primary)',
                      }}
                    >
                      Page header
                    </div>
                  }
                >
                  <div
                    style={{
                      fontFamily: ffm,
                      fontSize: 'var(--sv-font-size-xs)',
                      color: 'var(--sv-color-text-primary)',
                    }}
                  >
                    Page content
                  </div>
                </PageLayout>
              </div>
            </ComponentCard>

            {/* PageHeader */}
            <ComponentCard
              name="PageHeader"
              importLine="import { PageHeader } from '@sovereignfs/ui';"
              usage="Plugin page top section. Title + optional description + right-side action slot. Replaces the hand-rolled .pageHeader pattern in every plugin. An optional `icon` renders before the title text on both breakpoints. On mobile, description drops out and onBack/onMenuClick add an optional back button and vertical-ellipsis menu trigger."
            >
              <div style={{ width: '100%' }}>
                <PageHeader
                  title="Users"
                  description="Manage who has access to this instance."
                  action={<Button size="sm">Invite user</Button>}
                />
              </div>
            </ComponentCard>

            {/* Stack */}
            <ComponentCard
              name="Stack"
              importLine="import { Stack } from '@sovereignfs/ui';"
              usage="Parts one under the other, evenly apart (gap: xs/sm/md/lg/xl, default md). Use in place of a class with display: flex and a gap, and of margins between siblings."
            >
              <div style={{ width: '100%' }}>
                <Stack gap="sm">
                  <Card padding="sm">One</Card>
                  <Card padding="sm">Two</Card>
                </Stack>
              </div>
            </ComponentCard>

            {/* Row */}
            <ComponentCard
              name="Row"
              importLine="import { Row } from '@sovereignfs/ui';"
              usage="Parts side by side, centred and wrapping (gap sm by default). Buttons, a heading and its action (justify between), a button beside a labelled field (align end)."
            >
              <div style={{ width: '100%' }}>
                <Row>
                  <Button size="sm">Save</Button>
                  <Button size="sm" variant="secondary">
                    Cancel
                  </Button>
                </Row>
              </div>
            </ComponentCard>

            {/* Grid */}
            <ComponentCard
              name="Grid"
              importLine="import { Grid } from '@sovereignfs/ui';"
              usage="Equal columns that become one on a phone (columns: 2/3/4), or as many as fit (auto)."
            >
              <div style={{ width: '100%' }}>
                <Grid>
                  <Card padding="sm">One</Card>
                  <Card padding="sm">Two</Card>
                </Grid>
              </div>
            </ComponentCard>

            {/* Section */}
            <ComponentCard
              name="Section"
              importLine="import { Section } from '@sovereignfs/ui';"
              usage="A titled part of a page or card, named to a screen reader by its heading. Optional description, action and dividing line."
            >
              <div style={{ width: '100%' }}>
                <Section title="Devices" description="That can sign in to this account." divided>
                  <Card padding="sm">This laptop</Card>
                </Section>
              </div>
            </ComponentCard>

            {/* FormLayout */}
            <ComponentCard
              name="FormLayout"
              importLine="import { FormLayout } from '@sovereignfs/ui';"
              usage="A form with its fields, then its buttons, then what came of it, in the same places everywhere. Takes everything a form does and adds no behaviour."
            >
              <div style={{ width: '100%' }}>
                <FormLayout
                  onSubmit={(event) => event.preventDefault()}
                  actions={
                    <Button type="submit" size="sm">
                      Save name
                    </Button>
                  }
                >
                  <FormField label="Name">
                    {(field) => <Input {...field} defaultValue="Sovereign" />}
                  </FormField>
                </FormLayout>
              </div>
            </ComponentCard>

            {/* ListRow */}
            <ComponentCard
              name="ListRow"
              importLine="import { List, ListRow } from '@sovereignfs/ui';"
              usage="One thing in a framed List, with what can be done to it; the actions go under the text on a narrow screen. Use Item for a row that is itself a button."
            >
              <div style={{ width: '100%' }}>
                <List>
                  <ListRow
                    title="Mail"
                    description="https://mail.example.org"
                    actions={
                      <Button size="sm" variant="secondary">
                        Edit
                      </Button>
                    }
                  />
                  <ListRow title="Files" description="https://files.example.org" />
                </List>
              </div>
            </ComponentCard>

            {/* PageContainer */}
            <ComponentCard
              name="PageContainer"
              importLine="import { PageContainer } from '@sovereignfs/ui';"
              usage="The wrapper every plugin page renders through. Supplies the page gutter (padding: none/sm/md/lg, default md — the runtime shell no longer pads plugin content) and constrains width (maxWidth: sm/md/lg/full, default full). Use instead of declaring padding or max-width in a plugin's own CSS."
            >
              <div style={{ width: '100%', background: 'var(--sv-color-surface-sunken)' }}>
                <PageContainer maxWidth="sm" padding="md">
                  <div
                    style={{
                      background: 'var(--sv-color-surface-raised)',
                      border: '1px dashed var(--sv-color-border)',
                      borderRadius: 'var(--sv-radius-md)',
                      padding: 'var(--sv-space-4)',
                    }}
                  >
                    maxWidth=&quot;sm&quot; padding=&quot;md&quot;
                  </div>
                </PageContainer>
              </div>
            </ComponentCard>

            {/* Header */}
            <ComponentCard
              name="Header"
              importLine="import { Header } from '@sovereignfs/ui';"
              usage="The web top-bar header for shell: minimal plugins that own their whole viewport (no platform sidebar). Brand badge + optional active plugin on the left; launcher (AppsLauncher), notifications (NotificationsPanel), and avatarMenu (UserMenu) on the right — all real, shared, independently clickable components. Presentational only — see Components/Header for the mobile counterpart (MobileHeader) shown side by side."
            >
              <Header
                instanceName="Sovereign"
                homeHref="/launcher"
                plugin={{
                  // The plugin icon is 28px — the same size as the brand
                  // badge next to it, not a smaller inline glyph.
                  name: 'Notes',
                  icon: (
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 28,
                        height: 28,
                      }}
                    >
                      <span style={{ display: 'inline-flex', transform: 'scale(1.15)' }}>
                        <Icon name="file" size="lg" aria-hidden />
                      </span>
                    </span>
                  ),
                  href: '/notes',
                }}
                launcher={
                  <AppsLauncher
                    items={[
                      {
                        key: 'home',
                        icon: <Icon name="house" size="md" aria-hidden />,
                        label: 'Home',
                        href: '/launcher',
                      },
                      {
                        key: 'notes',
                        icon: <Icon name="file" size="md" aria-hidden />,
                        label: 'Notes',
                        href: '/notes',
                      },
                    ]}
                  />
                }
                notifications={<NotificationsPanel items={[]} unreadCount={0} />}
                avatarMenu={
                  <UserMenu
                    name="Kasun Benthara"
                    email="kasun@openfs.io"
                    items={[
                      { label: 'Account', icon: 'user', href: '/account' },
                      { label: 'Sign out', icon: 'log-out', destructive: true, onSelect: () => {} },
                    ]}
                    size="sm"
                  />
                }
              />
            </ComponentCard>

            {/* AppsLauncher */}
            <ComponentCard
              name="AppsLauncher"
              importLine="import { AppsLauncher } from '@sovereignfs/ui';"
              usage="The desktop 'Apps' switcher — a 28px grid trigger opening a Popover tile grid. The desktop counterpart to MobileAppsDrawer: same items shape (key/icon/label/href/onClick), different chrome. Presentational only — items are supplied already resolved; loading/error are separate props."
            >
              <AppsLauncher
                items={[
                  {
                    key: 'home',
                    icon: <Icon name="house" size="md" aria-hidden />,
                    label: 'Home',
                    href: '/launcher',
                  },
                  {
                    key: 'console',
                    icon: <Icon name="layout-dashboard" size="md" aria-hidden />,
                    label: 'Console',
                    href: '/console',
                  },
                  {
                    key: 'notes',
                    icon: <Icon name="file" size="md" aria-hidden />,
                    label: 'Notes',
                    href: '/notes',
                  },
                ]}
              />
            </ComponentCard>

            {/* NotificationsPanel */}
            <ComponentCard
              name="NotificationsPanel"
              importLine="import { NotificationsPanel } from '@sovereignfs/ui';"
              usage="The bell trigger + dropdown, generalized from the runtime shell's own NotificationBell — title/Mark all read/Clear all/close, then category-icon + title + time + unread-dot + dismiss rows. Pure presentation: no fetch/SSE/mark-read logic of its own; the consumer supplies already-resolved items and wires onOpen/onDismiss/onMarkAllRead/onClearAll."
            >
              <NotificationsPanel
                items={[
                  {
                    id: '1',
                    icon: <Icon name="layers" size="sm" aria-hidden />,
                    title: 'Added to a project',
                    timeLabel: '2d ago',
                    read: false,
                    onDismiss: () => {},
                  },
                ]}
                unreadCount={1}
                onMarkAllRead={() => {}}
                onClearAll={() => {}}
              />
            </ComponentCard>

            {/* Wordmark */}
            <ComponentCard
              name="Wordmark"
              importLine="import { Wordmark } from '@sovereignfs/ui';"
              usage="An app's name as its mark and its link home, for the brand of AppFrame and Header: lower case with a dot, the same in every app."
            >
              <Wordmark name="Shopper" href="#" />
            </ComponentCard>

            {/* UserMenu */}
            <ComponentCard
              name="UserMenu"
              importLine="import { UserMenu } from '@sovereignfs/ui';"
              usage="The account avatar trigger + dropdown, generalized from the runtime shell's own AccountMenu — accent-filled avatar, a name/email header block, then a plain item list. Presentational only: no auth/session logic — items carry their own onSelect and/or href (e.g. a real 'Sign out' item just does whatever the consuming app's sign-out requires)."
            >
              <UserMenu
                name="Kasun Benthara"
                email="kasun@openfs.io"
                items={[
                  { label: 'Account', icon: 'user', href: '/account' },
                  {
                    label: 'Preferences',
                    icon: 'sliders-horizontal',
                    href: '/account/preferences',
                  },
                  { label: 'Sign out', icon: 'log-out', destructive: true, onSelect: () => {} },
                ]}
              />
            </ComponentCard>

            {/* MobileHeader */}
            <ComponentCard
              name="MobileHeader"
              importLine="import { MobileHeader } from '@sovereignfs/ui';"
              usage="Mobile shell header content row (RFC 0088). Bell and avatarMenu are always rendered by the consumer; logo is optional — omit it for a default 'S' badge (matching the shell's own fallback brand icon), or supply your own. Title is the only content-level override. Presentational only — see Overview/Mobile Patterns for the full immutable/overridable boundary."
            >
              <div
                style={{
                  width: '100%',
                  background: 'var(--sv-color-surface)',
                  border: '1px solid var(--sv-color-border)',
                  borderRadius: 'var(--sv-radius-md)',
                  padding: '0 var(--sv-space-3)',
                }}
              >
                <MobileHeader
                  title="Tasks"
                  bell={<Icon name="bell" size="lg" aria-label="Notifications" />}
                  avatarMenu={<Avatar name="Jamie Doe" size="sm" />}
                />
              </div>
            </ComponentCard>

            {/* MobileFooter */}
            <ComponentCard
              name="MobileFooter"
              importLine="import { MobileFooter } from '@sovereignfs/ui';"
              usage="Mobile shell footer nav row (RFC 0088). The centered launcher (onOpenApps) is always rendered; leftIcons/rightIcons take 1 or 2 items each, symmetric so the launcher stays centered."
            >
              <div
                style={{
                  width: '100%',
                  background: 'var(--sv-color-surface)',
                  border: '1px solid var(--sv-color-border)',
                  borderRadius: 'var(--sv-radius-md)',
                  padding: '0 var(--sv-space-3)',
                }}
              >
                <MobileFooter
                  onOpenApps={() => {}}
                  leftIcons={[{ icon: <Icon name="house" size="md" aria-hidden />, label: 'Home' }]}
                  rightIcons={[
                    { icon: <Icon name="search" size="md" aria-hidden />, label: 'Search' },
                  ]}
                />
              </div>
            </ComponentCard>

            {/* MobileAppsDrawer */}
            <ComponentCard
              name="MobileAppsDrawer"
              importLine="import { MobileAppsDrawer } from '@sovereignfs/ui';"
              usage="The mobile 'Apps' bottom sheet: a 3-column tile grid matching the runtime shell's own Apps drawer exactly (56px icon tiles, radius 14px). No header row — Drawer's own grab handle plus swipe-down/scrim-tap dismissal are enough. The tile list is supplied by the consumer via `items` — e.g. installed plugins for the shell, or a plugin's own sections for its own launcher button."
            >
              <MobileAppsDrawerDemo />
            </ComponentCard>

            {/* LockedState */}
            <ComponentCard
              name="LockedState"
              importLine="import { LockedState } from '@sovereignfs/ui';"
              usage="What an encrypted app shows where this browser cannot open something: reason locked (with the app's Unlock link) or removed (sharing stopped, optionally naming who). Built on EmptyState; the action comes from the consumer. Experimental."
            >
              <LockedState
                reason="locked"
                appName="Notes"
                action={<ButtonLink href="#unlock">Unlock</ButtonLink>}
              />
            </ComponentCard>

            {/* RecoveryKit */}
            <ComponentCard
              name="RecoveryKit"
              importLine="import { RecoveryKit } from '@sovereignfs/ui';"
              usage="The recovery kit, shown once at set-up: fourteen groups, Print and Save as a file, and Continue held off until the person says they kept it. Takes the kit's text; never the bytes. ownerCanRecover, when the instance's owner turned on recovery, says the kit is not the only way back. Experimental."
            >
              <RecoveryKit
                kit="000G-40R4-0M30-E209-185G-R38E-1W81-24GK-2GAH-C5RR-34D1-P70X-3RFG-K7Q2"
                instanceName="Rohr"
                onContinue={() => {}}
              />
            </ComponentCard>

            {/* EmptyState */}
            <ComponentCard
              name="EmptyState"
              importLine="import { EmptyState } from '@sovereignfs/ui';"
              usage="Zero-data placeholder. Icon slot, heading, description, and optional CTA. Use whenever a list or table has no rows."
            >
              <EmptyState
                icon="search"
                heading="No results found"
                description="Try adjusting your search."
                action={
                  <Button variant="secondary" size="sm">
                    Clear filters
                  </Button>
                }
              />
            </ComponentCard>

            {/* OfflineGate */}
            <ComponentCard
              name="OfflineGate"
              importLine="import { OfflineGate } from '@sovereignfs/ui';"
              usage="Blocks an administrative/settings surface from rendering possibly-stale cached content while offline, showing an EmptyState instead. Reads the live useIsOffline() hook — toggle DevTools > Network > Offline to see it swap. Wrap the body of a surface like Console or Account where operating against stale data is actively wrong, not every page."
            >
              <OfflineGate surfaceName="Console">
                <p style={{ margin: 0, fontFamily: 'var(--sv-font-family)', fontSize: 14 }}>
                  Renders normally while online.
                </p>
              </OfflineGate>
            </ComponentCard>

            {/* DeviceOnlyGate */}
            <ComponentCard
              name="DeviceOnlyGate"
              importLine="import { DeviceOnlyGate } from '@sovereignfs/ui';"
              usage="Blocks a device-only-tier app's content on a surface without the durable, encrypted, device-auth-gated store that tier needs. `available` is the caller's own answer to whether that tier is available here — a capability signal, never a security boundary; the real protection is that the data is encrypted regardless."
            >
              <DeviceOnlyGate available={false} surfaceName="Wallet">
                <p style={{ margin: 0, fontFamily: 'var(--sv-font-family)', fontSize: 14 }}>
                  Renders normally when available.
                </p>
              </DeviceOnlyGate>
            </ComponentCard>

            {/* DeviceStorageKeyGate */}
            <ComponentCard
              name="DeviceStorageKeyGate"
              importLine="import { DeviceStorageKeyGate } from '@sovereignfs/ui';"
              usage="Blocks a device-only-tier app's content until the user has set up their Device Storage Key. `status` is the caller's own device-storage-key status. Enrollment is centralized in one place, not per app — `setupAction` is where the caller supplies a link there."
            >
              <DeviceStorageKeyGate
                status="not-set-up"
                surfaceName="Notes"
                setupAction={
                  <a href="/account/security" style={{ color: 'var(--sv-color-accent)' }}>
                    Go to Account → Security
                  </a>
                }
              >
                <p style={{ margin: 0, fontFamily: 'var(--sv-font-family)', fontSize: 14 }}>
                  Renders normally once set up.
                </p>
              </DeviceStorageKeyGate>
            </ComponentCard>

            {/* Spinner */}
            <ComponentCard
              name="Spinner"
              importLine="import { Spinner } from '@sovereignfs/ui';"
              usage="CSS-animated loading ring in sm/md/lg sizes matching icon-size tokens. Pauses under prefers-reduced-motion. Sets role='status' with aria-label."
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <Spinner size="sm" />
                <Spinner size="md" />
                <Spinner size="lg" />
              </div>
            </ComponentCard>

            {/* Avatar */}
            <ComponentCard
              name="Avatar"
              importLine="import { Avatar } from '@sovereignfs/ui';"
              usage="User representation. Shows image when src loads; falls back to initials derived from name. Three sizes. Always sets alt text for accessibility."
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar name="Jane Smith" size="sm" />
                <Avatar name="Jane Smith" size="md" />
                <Avatar name="Jane Smith" size="lg" />
                <Avatar name="Admin" src="https://i.pravatar.cc/150?u=sb" size="lg" />
              </div>
            </ComponentCard>

            {/* AvatarStack */}
            <ComponentCard
              name="AvatarStack"
              importLine="import { AvatarStack } from '@sovereignfs/ui';"
              usage="Who is in something: overlapping avatars with a '+N' count beyond a limit. One image to a screen reader, named for everyone in it."
            >
              <AvatarStack
                label="Going"
                max={3}
                people={[
                  { name: 'Ada Lovelace' },
                  { name: 'Grace Hopper' },
                  { name: 'Sam Rivera' },
                  { name: 'Noor Khan' },
                  { name: 'Leila Haddad' },
                ]}
              />
            </ComponentCard>

            {/* FloatingActionButton */}
            <ComponentCard
              name="FloatingActionButton"
              importLine="import { FloatingActionButton } from '@sovereignfs/ui';"
              usage="A phone's one main action: a round button above MobileFooter, clear of the safe area. A button, or a link with an href. Shown here in place; in an app it is fixed to the screen."
            >
              <div style={{ position: 'relative', height: 96, transform: 'translateZ(0)' }}>
                <FloatingActionButton
                  label="Check in"
                  icon={<Icon name="plus" size="lg" aria-hidden />}
                  extended
                />
              </div>
            </ComponentCard>

            {/* PhotoGallery */}
            <ComponentCard
              name="PhotoGallery"
              importLine="import { PhotoGallery, PhotoGrid, PhotoViewer } from '@sovereignfs/ui';"
              usage="Photos shown well: a grid of thumbnails that opens a full-screen viewer. Swipe or arrow keys between photos, pinch or double-tap to zoom, Esc or a swipe down to close, a caption slot, focus returned. Shows only the addresses it is given, blob: URLs included."
            >
              <PhotoGallery
                photos={['Harbour', 'Tram', 'Bakery'].map((name, index) => ({
                  id: name,
                  alt: `${name}, drawn for the gallery`,
                  caption: name,
                  src: `data:image/svg+xml;utf8,${encodeURIComponent(
                    `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="hsl(${index * 90 + 200} 55% 62%)"/></svg>`,
                  )}`,
                }))}
              />
            </ComponentCard>

            {/* Map */}
            <ComponentCard
              name="Map"
              importLine="import { Map } from '@sovereignfs/ui/map';"
              usage="MapLibre GL JS in the suite's style, from a style the app serves. Markers are labelled buttons (clustered when close), plus a line, fit to points, the person's position and choosing a point. Makes no request to an address the app did not give. Its own entry, so an app with no map carries no MapLibre."
            >
              <div style={{ height: 220 }}>
                <Map
                  styleUrl={`data:application/json,${encodeURIComponent(
                    JSON.stringify({
                      version: 8,
                      sources: {},
                      layers: [
                        {
                          id: 'background',
                          type: 'background',
                          paint: { 'background-color': '#e8edf2' },
                        },
                      ],
                    }),
                  )}`}
                  ariaLabel="Places in Portugal"
                  workerUrl={workerUrl}
                  markers={[
                    { id: 'lisbon', lat: 38.7223, lng: -9.1393, label: 'Lisbon' },
                    { id: 'porto', lat: 41.1579, lng: -8.6291, label: 'Porto' },
                  ]}
                  line={[
                    { lat: 38.7223, lng: -9.1393 },
                    { lat: 41.1579, lng: -8.6291 },
                  ]}
                />
              </div>
            </ComponentCard>

            {/* NavTabs */}
            <ComponentCard
              name="NavTabs"
              importLine="import { NavTabs } from '@sovereignfs/ui';"
              usage="Underline-style navigation tabs for plugin-level page routing. Distinct from the contained Tabs component. Scrolls horizontally on mobile with no visible scrollbar."
            >
              <div style={{ width: '100%' }}>
                <NavTabs
                  items={[
                    { label: 'Profile', href: '#', active: true },
                    { label: 'Security', href: '#' },
                    { label: 'Preferences', href: '#' },
                    { label: 'Data', href: '#' },
                  ]}
                />
              </div>
            </ComponentCard>

            {/* NavList */}
            <ComponentCard
              name="NavList"
              importLine="import { NavList } from '@sovereignfs/ui';"
              usage='Vertical list of icon+label rows, optionally grouped under section headers. static: active row highlighted, no chevron — a persistent sidebar. drilldown: trailing chevron on every row, no active state — a native-Settings-app style index. density="compact" (static only) shrinks row height for a short, always-visible list. Framework-agnostic like NavTabs; supply active/renderLink from the consumer.'
            >
              <div style={{ width: '100%', maxWidth: 220 }}>
                <NavList
                  variant="static"
                  aria-label="Example sections"
                  groups={[
                    {
                      id: 'overview',
                      items: [
                        {
                          id: 'overview',
                          label: 'Overview',
                          href: '#',
                          icon: 'layout-dashboard',
                          active: true,
                        },
                      ],
                    },
                    {
                      id: 'people',
                      label: 'People',
                      items: [
                        { id: 'users', label: 'Users', href: '#', icon: 'users' },
                        { id: 'groups', label: 'Groups', href: '#', icon: 'layers' },
                      ],
                    },
                  ]}
                />
              </div>
            </ComponentCard>

            {/* Tooltip */}
            <ComponentCard
              name="Tooltip"
              importLine="import { Tooltip } from '@sovereignfs/ui';"
              usage="CSS-only hover/focus hint. Four placements. Wired to its trigger via aria-describedby. No JS positioning — RSC-safe."
            >
              <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                <Tooltip content="Saved to your account" side="top">
                  <Button variant="secondary" size="sm">
                    Save
                  </Button>
                </Tooltip>
                <Tooltip content="Cannot be undone" side="right">
                  <Button variant="destructive" size="sm">
                    Delete
                  </Button>
                </Tooltip>
              </div>
            </ComponentCard>

            {/* CheckableListRow */}
            <ComponentCard
              name="CheckableListRow"
              importLine="import { CheckableListRow } from '@sovereignfs/ui';"
              usage="Whole-row tap target that toggles a checked state, with strike-through on the label — for 'tap the row to mark it done' lists (not a form checkbox)."
            >
              <CheckableListRowDemo />
            </ComponentCard>

            {/* MemberMultiSelect */}
            <ComponentCard
              name="MemberMultiSelect"
              importLine="import { MemberMultiSelect } from '@sovereignfs/ui';"
              usage="Checkbox list for picking any number of people from an already-resolved option set. Domain-agnostic about guest vs. instance-user options; pair with SuggestionInput for search + add."
            >
              <MemberMultiSelectDemo />
            </ComponentCard>

            {/* Checkbox */}
            <ComponentCard
              name="Checkbox"
              importLine="import { Checkbox } from '@sovereignfs/ui';"
              usage="Accessible checkbox with optional animated strike-through on the label when checked. Used in task lists. Tap target expands to 44px under (pointer: coarse) without growing the visible 18px box."
            >
              {(() => {
                const [a, setA] = useState(false);
                const [b, setB] = useState(true);
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <Checkbox checked={a} onChange={setA} label="Unchecked task" strikeThrough />
                    <Checkbox checked={b} onChange={setB} label="Completed task" strikeThrough />
                  </div>
                );
              })()}
            </ComponentCard>

            {/* RadioGroup */}
            <ComponentCard
              name="RadioGroup"
              importLine="import { RadioGroup } from '@sovereignfs/ui';"
              usage="Single-select list of options. Renders real <input type=radio> elements sharing one name, so arrow-key navigation between options is native browser behavior, not hand-rolled."
            >
              {(() => {
                const [size, setSize] = useState('md');
                return (
                  <RadioGroup
                    items={[
                      { label: 'Small', value: 'sm' },
                      { label: 'Medium', value: 'md' },
                      { label: 'Large', value: 'lg' },
                    ]}
                    value={size}
                    onChange={setSize}
                    aria-label="Size"
                  />
                );
              })()}
            </ComponentCard>

            {/* Slider */}
            <ComponentCard
              name="Slider"
              importLine="import { Slider } from '@sovereignfs/ui';"
              usage="Single-thumb range input. A native <input type=range> under custom styling — arrow keys, Home/End, and touch-drag all come from the browser."
            >
              {(() => {
                const [value, setValue] = useState(50);
                return (
                  <div style={{ width: 240 }}>
                    <Slider value={value} onChange={setValue} min={0} max={100} label="Volume" />
                  </div>
                );
              })()}
            </ComponentCard>

            {/* Progress */}
            <ComponentCard
              name="Progress"
              importLine="import { Progress } from '@sovereignfs/ui';"
              usage="Determinate progress bar. role=progressbar with aria-valuenow/min/max so screen readers announce the current value."
            >
              <div style={{ width: 240 }}>
                <Progress value={65} label="Upload progress" />
              </div>
            </ComponentCard>

            {/* Table */}
            <ComponentCard
              name="Table"
              importLine="import { Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell } from '@sovereignfs/ui';"
              usage="Thin, styled wrappers around the native table elements. Not a data grid — no sort/filter/virtualization. Scrolls horizontally (masked-edge fade) at any viewport size."
            >
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Plugin</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  <TableRow>
                    <TableCell>sovereign-tasks</TableCell>
                    <TableCell>Active</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>sovereign-shopper</TableCell>
                    <TableCell>Disabled</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </ComponentCard>

            {/* Alert */}
            <ComponentCard
              name="Alert"
              importLine="import { Alert } from '@sovereignfs/ui';"
              usage="Inline, non-dismissible banner. Distinct from Toast (transient) and SystemBanner (instance-wide) — for form-level errors or explaining an empty/blocked state. Leading icon defaults per variant; pass icon to override or icon={false} to suppress."
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Alert variant="error" heading="Something went wrong">
                  We couldn’t save your changes. Check your connection and try again.
                </Alert>
                <Alert variant="success">Invite sent.</Alert>
                <Alert variant="neutral">This project has no members yet.</Alert>
              </div>
            </ComponentCard>

            {/* Breadcrumb */}
            <ComponentCard
              name="Breadcrumb"
              importLine="import { Breadcrumb } from '@sovereignfs/ui';"
              usage="Link trail. The last item (no href) renders as plain text with aria-current=page. Pass renderLink to keep navigation client-side inside overlay-shell plugins."
            >
              <Breadcrumb
                items={[
                  { label: 'Console', href: '/console' },
                  { label: 'Plugins', href: '/console/plugins' },
                  { label: 'sovereign-tasks' },
                ]}
              />
            </ComponentCard>

            {/* LegalLinks */}
            <ComponentCard
              name="LegalLinks"
              importLine="import { LegalLinks } from '@sovereignfs/ui';"
              usage="Privacy Policy / Terms of Service link row for standalone auth pages (login, register, forgot/reset password). Pass renderLink to keep navigation client-side if ever mounted inside an SPA-like shell."
            >
              <LegalLinks />
            </ComponentCard>

            {/* The sign-in forms (RFC 0007) */}
            <ComponentCard
              name="SignInForm"
              importLine="import { SignInForm } from '@sovereignfs/ui';"
              usage="The sign-in of core and every app. It draws and collects; the app signs in with @sovereignfs/auth/client and passes back pending, error and unverified. renderLink keeps links client-side."
            >
              <SignInForm
                appName="Sovereign"
                onSubmit={() => undefined}
                forgotPasswordHref="#"
                signUpHref="#"
              />
            </ComponentCard>
            <ComponentCard
              name="SignUpForm"
              importLine="import { SignUpForm } from '@sovereignfs/ui';"
              usage="Creating an account: a name, the address (an invitation's, kept), the password typed twice, and the terms when the app has them; then the wait for a verification link."
            >
              <SignUpForm
                appName="Sovereign"
                passwordHint="At least 8 characters."
                onSubmit={() => undefined}
                signInHref="#"
              />
            </ComponentCard>
            <ComponentCard
              name="ForgotPasswordForm"
              importLine="import { ForgotPasswordForm } from '@sovereignfs/ui';"
              usage="Asking for a reset link. What it says once sent is the same whether or not the address has an account."
            >
              <ForgotPasswordForm onSubmit={() => undefined} signInHref="#" />
            </ComponentCard>
            <ComponentCard
              name="ResetPasswordForm"
              importLine="import { ResetPasswordForm } from '@sovereignfs/ui';"
              usage="A new password from the emailed link, typed twice; a link that ran out offers a new one."
            >
              <ResetPasswordForm
                passwordHint="At least 8 characters."
                onSubmit={() => undefined}
                signInHref="#"
                newLinkHref="#"
              />
            </ComponentCard>
            <ComponentCard
              name="TwoFactorForm"
              importLine="import { TwoFactorForm } from '@sovereignfs/ui';"
              usage="The second sign-in step: the authenticator's six digits, a backup code, or a passkey instead. No 'trust this device'."
            >
              <TwoFactorForm onSubmit={() => undefined} signInAgainHref="#" />
            </ComponentCard>
            <ComponentCard
              name="SessionsPanel"
              importLine="import { SessionsPanel } from '@sovereignfs/ui';"
              usage="A person's own sessions, each ended by the app's server action (which checks it is theirs); ActionResult is the answer's shape."
            >
              <SessionsPanel
                sessions={[
                  {
                    id: 'a',
                    current: true,
                    device: 'Safari on iOS',
                    ipAddress: null,
                    signedInAt: 0,
                    lastActiveAt: 0,
                  },
                ]}
                endSession={() => Promise.resolve({ ok: true })}
                endOthers={() => Promise.resolve({ ok: true })}
              />
            </ComponentCard>
            <ComponentCard
              name="ChangePasswordForm"
              importLine="import { ChangePasswordForm } from '@sovereignfs/ui';"
              usage="Changing the password: the current one, then the new. The app changes it with @sovereignfs/auth/client and passes back done or error."
            >
              <ChangePasswordForm onSubmit={() => undefined} />
            </ComponentCard>
            <ComponentCard
              name="LinkSovereignPanel"
              importLine="import { LinkSovereignPanel } from '@sovereignfs/ui';"
              usage="Linking an account of the app's own to the person's Sovereign account, after their password. The app starts it with linkToSovereign from @sovereignfs/auth/client and passes back the outcome from the page's address."
            >
              <LinkSovereignPanel linked={false} onSubmit={() => undefined} />
            </ComponentCard>

            <ComponentCard
              name="TwoFactorPanel"
              importLine="import { TwoFactorPanel } from '@sovereignfs/ui';"
              usage="Turning the second sign-in step on and off, and its backup codes. The app gives the steps (twoFactorSettings from @sovereignfs/auth/client) and the QR code's encoder."
            >
              <TwoFactorPanel
                enabled={false}
                verified
                start={() => Promise.resolve({ off: true })}
                confirm={() => Promise.resolve({})}
                renderQr={() => null}
                onDone={() => undefined}
              />
            </ComponentCard>
            <ComponentCard
              name="ProfilePanel"
              importLine="import { ProfilePanel } from '@sovereignfs/ui';"
              usage="A person's picture, name and address. The app saves the name (saveName) and prepares and keeps the picture on its own route."
            >
              <ProfilePanel
                name="Ada Lovelace"
                email="ada@example.com"
                image={null}
                saveName={() => Promise.resolve({})}
                preparePicture={(file) => Promise.resolve(file)}
                savePicture={() => Promise.resolve({ image: null })}
              />
            </ComponentCard>

            {/* ConsentPrompt */}
            <ComponentCard
              name="ConsentPrompt"
              importLine="import { ConsentPrompt } from '@sovereignfs/ui';"
              usage="Consent screen shown before one plugin is allowed to read another plugin's data (RFC 0002 data grants) or connect to an external service on the user's behalf. description should come from the provider's own manifest declaration, never caller-supplied copy."
            >
              <ConsentPrompt
                consumerName="Ledger"
                providerName="Finance Tracker"
                contract="expenses"
                description="Monthly expense totals by category, no transaction-level detail."
                onAllow={() => {}}
                onDeny={() => {}}
              />
            </ComponentCard>

            {/* Markdown */}
            <ComponentCard
              name="Markdown"
              importLine="import { Markdown } from '@sovereignfs/ui';"
              usage="Renders a constrained markdown subset (headings, paragraphs, bold/italic/code, links, ordered and unordered lists, fenced code blocks, blockquotes) as Typography-based React elements — no HTML string injection. Built for first-party long-form content and model-generated replies; still not a full CommonMark parser (no tables, images, or nested blocks)."
            >
              <Markdown
                content={
                  '## Heading\n\nA paragraph with **bold** and a [link](/privacy).\n\n- One\n- Two\n\n1. First\n2. Second\n\n```ts\nconst a = 1;\n```'
                }
              />
            </ComponentCard>

            {/* Pagination */}
            <ComponentCard
              name="Pagination"
              importLine="import { Pagination } from '@sovereignfs/ui';"
              usage="Page-number / prev-next control. Shows first, last, and pages near the current one, with an ellipsis for gaps once the page count grows."
            >
              {(() => {
                const [page, setPage] = useState(4);
                return <Pagination page={page} totalPages={12} onChange={setPage} />;
              })()}
            </ComponentCard>

            {/* Kbd */}
            <ComponentCard
              name="Kbd"
              importLine="import { Kbd } from '@sovereignfs/ui';"
              usage="Inline keyboard-key styling. Renders a real <kbd> element."
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Kbd>Ctrl</Kbd>
                <span>+</span>
                <Kbd>K</Kbd>
              </span>
            </ComponentCard>

            {/* Collapsible */}
            <ComponentCard
              name="Collapsible"
              importLine="import { Collapsible } from '@sovereignfs/ui';"
              usage="Single expand/collapse primitive. Independently useful (e.g. a 'show more' toggle), and composed internally by Accordion."
            >
              {(() => {
                const [open, setOpen] = useState(false);
                return (
                  <Collapsible open={open} onOpenChange={setOpen} trigger="Advanced settings">
                    These settings are rarely needed — change them only if you know what you're
                    doing.
                  </Collapsible>
                );
              })()}
            </ComponentCard>

            {/* Accordion */}
            <ComponentCard
              name="Accordion"
              importLine="import { Accordion } from '@sovereignfs/ui';"
              usage="One or more Collapsible sections. type=single closes other sections when one opens; type=multiple allows any number open at once."
            >
              {(() => {
                const [openIds, setOpenIds] = useState<string[]>(['plugins']);
                return (
                  <Accordion
                    items={[
                      {
                        id: 'plugins',
                        trigger: 'What plugins ship by default?',
                        content:
                          'Only the platform plugins (Console, Launcher, Account) plus Sovereign Tasks.',
                      },
                      {
                        id: 'hosting',
                        trigger: 'Can I self-host this?',
                        content:
                          'Yes — Sovereign is designed to be self-hosted via Docker Compose.',
                      },
                    ]}
                    type="single"
                    openIds={openIds}
                    onOpenIdsChange={setOpenIds}
                  />
                );
              })()}
            </ComponentCard>

            {/* AspectRatio */}
            <ComponentCard
              name="AspectRatio"
              importLine="import { AspectRatio } from '@sovereignfs/ui';"
              usage="Constrains content (image, video, embed) to a fixed ratio."
            >
              <div style={{ width: 200 }}>
                <AspectRatio ratio={16 / 9}>
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      background: 'var(--sv-color-surface-sunken)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--sv-color-text-muted)',
                      fontSize: 'var(--sv-font-size-xs)',
                    }}
                  >
                    16:9
                  </div>
                </AspectRatio>
              </div>
            </ComponentCard>

            {/* Skeleton */}
            <ComponentCard
              name="Skeleton"
              importLine="import { Skeleton } from '@sovereignfs/ui';"
              usage="The place of something that is loading, in its shape: a block, lines of text or a circle."
            >
              <Skeleton shape="text" lines={3} width={180} />
            </ComponentCard>

            {/* Separator */}
            <ComponentCard
              name="Separator"
              importLine="import { Separator } from '@sovereignfs/ui';"
              usage="A line between two things, across or down. The Stack or Row it is in gives the space."
            >
              <Separator />
            </ComponentCard>

            {/* InputGroup */}
            <ComponentCard
              name="InputGroup"
              importLine="import { InputGroup } from '@sovereignfs/ui';"
              usage="A field with an icon, a unit or a button in it."
            >
              <InputGroup end="kg">
                <Input aria-label="Weight in kg" defaultValue="72" />
              </InputGroup>
            </ComponentCard>

            {/* InputOTP */}
            <ComponentCard
              name="InputOTP"
              importLine="import { InputOTP } from '@sovereignfs/ui';"
              usage="A one-time code of digits, a box for each. Takes a pasted code and the one a phone fills in."
            >
              <InputOTPDemo />
            </ComponentCard>

            {/* ToggleButton */}
            <ComponentCard
              name="ToggleButton"
              importLine="import { ToggleButton } from '@sovereignfs/ui';"
              usage="A button that stays pressed: a star, a filter, bold in a toolbar."
            >
              <ToggleButtonDemo />
            </ComponentCard>

            {/* ToggleButtonGroup */}
            <ComponentCard
              name="ToggleButtonGroup"
              importLine="import { ToggleButtonGroup } from '@sovereignfs/ui';"
              usage="A few choices of which any number may be on. For exactly one, use SegmentedControl."
            >
              <ToggleButtonGroupDemo />
            </ComponentCard>

            {/* ButtonGroup */}
            <ComponentCard
              name="ButtonGroup"
              importLine="import { ButtonGroup } from '@sovereignfs/ui';"
              usage="Visually joins adjacent Buttons into one control (shared border, connected corners)."
            >
              <ButtonGroup aria-label="View">
                <Button variant="secondary" size="sm">
                  Day
                </Button>
                <Button variant="secondary" size="sm">
                  Week
                </Button>
                <Button variant="secondary" size="sm">
                  Month
                </Button>
              </ButtonGroup>
            </ComponentCard>

            {/* Item */}
            <ComponentCard
              name="Item"
              importLine="import { Item } from '@sovereignfs/ui';"
              usage="Generic row primitive: leading slot, title + optional description, trailing slot. For settings rows and list rows that don't fit Menu's own item shape."
            >
              <Item
                title="Notifications"
                description="Manage email and push alerts"
                leading={<Icon name="bell" aria-hidden />}
                trailing={<Icon name="chevron-right" size="sm" aria-hidden />}
                onClick={() => {}}
              />
            </ComponentCard>

            {/* Label */}
            <ComponentCard
              name="Label"
              importLine="import { Label } from '@sovereignfs/ui';"
              usage="Standalone accessible form label, independent of FormField. Use FormField when a control needs hint/error text too."
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <Label htmlFor="label-demo-input">Email address</Label>
                <input
                  id="label-demo-input"
                  type="email"
                  placeholder="you@sovereign.local"
                  style={{
                    padding: 'var(--sv-space-2) var(--sv-space-3)',
                    border: '1px solid var(--sv-color-border-strong)',
                    borderRadius: 'var(--sv-radius-md)',
                    fontFamily: 'var(--sv-font-family)',
                    fontSize: 'var(--sv-font-size-sm)',
                  }}
                />
              </div>
            </ComponentCard>

            {/* ScrollArea */}
            <ComponentCard
              name="ScrollArea"
              importLine="import { ScrollArea } from '@sovereignfs/ui';"
              usage="Styled scrollable container — thin, token-colored scrollbar instead of the OS default. Native overflow scrolling underneath."
            >
              <ScrollArea maxHeight={120}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 4 }}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <div key={i} style={{ fontSize: 13 }}>
                      Row {i + 1}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </ComponentCard>

            {/* Typography */}
            <ComponentCard
              name="Typography"
              importLine="import { Typography } from '@sovereignfs/ui';"
              usage="Text bound to the design system's font-size/weight scale. Pass `as` to override the rendered tag while keeping the variant's visual style."
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Typography variant="h3">Heading 3</Typography>
                <Typography variant="body">Body copy for descriptions.</Typography>
                <Typography variant="caption">Caption — secondary text.</Typography>
              </div>
            </ComponentCard>

            {/* Marker */}
            <ComponentCard
              name="Marker"
              importLine="import { Marker } from '@sovereignfs/ui';"
              usage="Inline citation/reference marker — attributes part of an assistant answer to a source (Sovereign Harness 'source trace', RFC 0040)."
            >
              <p style={{ fontSize: 14, margin: 0 }}>
                Your next task is due Thursday
                <Marker index={1} label="Source: Tasks" onClick={() => {}} />.
              </p>
            </ComponentCard>

            {/* Message */}
            <ComponentCard
              name="Message"
              importLine="import { Message } from '@sovereignfs/ui';"
              usage="A single chat turn for the Sovereign Harness assistant. role is user/assistant/tool, matching harness_messages (RFC 0040). Content is caller-controlled ReactNode."
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Message sender="user">What's on my plate this week?</Message>
                <Message sender="assistant">You have 3 tasks due this week.</Message>
              </div>
            </ComponentCard>

            {/* MessageScroller */}
            <ComponentCard
              name="MessageScroller"
              importLine="import { MessageScroller } from '@sovereignfs/ui';"
              usage="Auto-scrolling chat container. Scrolls to the newest message while the user is near the bottom; shows a 'New messages' button instead of yanking them down if they've scrolled up."
            >
              <div style={{ height: 160, border: '1px solid var(--sv-color-border)' }}>
                <MessageScroller>
                  <Message sender="user">Hi there</Message>
                  <Message sender="assistant">How can I help?</Message>
                </MessageScroller>
              </div>
            </ComponentCard>

            {/* HoverCard */}
            <ComponentCard
              name="HoverCard"
              importLine="import { HoverCard } from '@sovereignfs/ui';"
              usage="Hover-triggered popover on desktop, tap-to-toggle on touch. Built on Popover for positioning — adds hover-intent timing and the touch fallback. Opens on keyboard focus too."
            >
              <HoverCard
                aria-label="User preview"
                trigger={
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                  >
                    <Avatar name="Jane Smith" size="sm" />
                  </button>
                }
              >
                <div style={{ padding: 'var(--sv-space-3)', fontSize: 14 }}>
                  <div style={{ fontWeight: 600 }}>Jane Smith</div>
                  <div style={{ color: 'var(--sv-color-text-muted)' }}>jane@sovereign.local</div>
                </div>
              </HoverCard>
            </ComponentCard>

            {/* ContextMenu */}
            <ComponentCard
              name="ContextMenu"
              importLine="import { ContextMenu } from '@sovereignfs/ui';"
              usage="Right-click menu on desktop, long-press on touch. Desktop positioning reuses Popover's collision detection anchored to the click point; touch opens the same items in a Drawer."
            >
              <ContextMenu
                aria-label="Row actions"
                items={[
                  { label: 'Rename', onSelect: () => {} },
                  { label: 'Duplicate', onSelect: () => {} },
                  { type: 'separator' },
                  { label: 'Delete', destructive: true, onSelect: () => {} },
                ]}
              >
                <div
                  style={{
                    padding: 'var(--sv-space-4)',
                    border: '1px dashed var(--sv-color-border-strong)',
                    borderRadius: 'var(--sv-radius-md)',
                    textAlign: 'center',
                    fontSize: 14,
                    color: 'var(--sv-color-text-muted)',
                  }}
                >
                  Right-click here
                </div>
              </ContextMenu>
            </ComponentCard>

            {/* NavigationMenu */}
            <ComponentCard
              name="NavigationMenu"
              importLine="import { NavigationMenu } from '@sovereignfs/ui';"
              usage="Top-level nav bar where some items open a flyout panel. Desktop-oriented — a hover-triggered flyout bar has no mobile equivalent."
            >
              <NavigationMenu
                aria-label="Main"
                items={[
                  { label: 'Home', href: '/home' },
                  {
                    label: 'Products',
                    content: (
                      <div style={{ padding: 'var(--sv-space-3)', fontSize: 14 }}>
                        Tasks · Ledger · Shopper
                      </div>
                    ),
                  },
                ]}
              />
            </ComponentCard>

            {/* Menubar */}
            <ComponentCard
              name="Menubar"
              importLine="import { Menubar } from '@sovereignfs/ui';"
              usage="Desktop app-style menu bar (File/Edit/View...). A thin composition of NavigationMenu with MenuEntries as each item's flyout content."
            >
              <Menubar
                menus={[
                  {
                    label: 'File',
                    items: [
                      { label: 'New conversation', onSelect: () => {} },
                      { label: 'Export', onSelect: () => {} },
                    ],
                  },
                  {
                    label: 'Edit',
                    items: [
                      { label: 'Undo', onSelect: () => {} },
                      { label: 'Redo', onSelect: () => {} },
                    ],
                  },
                ]}
              />
            </ComponentCard>

            {/* Command */}
            <ComponentCard
              name="Command"
              importLine="import { Command } from '@sovereignfs/ui';"
              usage="⌘K-style command palette. Opened via Dialog for the modal shell — adds the search input, substring filtering, and arrow-key/Enter selection. Controlled: consumer owns the open state."
            >
              <CommandDemo />
            </ComponentCard>

            {/* Resizable */}
            <ComponentCard
              name="Resizable"
              importLine="import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@sovereignfs/ui';"
              usage="A row or column of resizable panes. Each handle resizes only its two immediate neighbor panels. Desktop-oriented — panels render at their default sizes on touch."
            >
              <div style={{ width: '100%', height: 160 }}>
                <ResizablePanelGroup direction="horizontal">
                  <ResizablePanel defaultSize={30} minSize={15} maxSize={50}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                        fontSize: 14,
                        color: 'var(--sv-color-text-muted)',
                      }}
                    >
                      Sidebar
                    </div>
                  </ResizablePanel>
                  <ResizableHandle aria-label="Resize sidebar" />
                  <ResizablePanel defaultSize={70}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                        fontSize: 14,
                        color: 'var(--sv-color-text-muted)',
                      }}
                    >
                      Content
                    </div>
                  </ResizablePanel>
                </ResizablePanelGroup>
              </div>
            </ComponentCard>

            {/* DataTable */}
            <ComponentCard
              name="DataTable"
              importLine="import { DataTable } from '@sovereignfs/ui';"
              usage="Sortable table built on Table. Column-driven: pass columns + data instead of composing TableRow/TableCell by hand. Clicking a sortable header cycles ascending → descending → unsorted."
            >
              <DataTable
                columns={[
                  { key: 'name', header: 'Plugin', sortable: true },
                  { key: 'installs', header: 'Installs', sortable: true, align: 'end' },
                ]}
                data={[
                  { id: 'tasks', name: 'sovereign-tasks', installs: 482 },
                  { id: 'ledger', name: 'sovereign-ledger', installs: 219 },
                  { id: 'shopper', name: 'sovereign-shopper', installs: 37 },
                ]}
                getRowKey={(row) => row.id}
              />
            </ComponentCard>

            {/* Combobox */}
            <ComponentCard
              name="Combobox"
              importLine="import { Combobox } from '@sovereignfs/ui';"
              usage="A searchable single-select: Popover on desktop, a bottom-sheet Drawer on mobile. For a short fixed list where search adds no value, use Select's native <select> instead."
            >
              <ComboboxDemo />
            </ComponentCard>

            {/* DragHandleRow */}
            <ComponentCard
              name="DragHandleRow"
              importLine="import { DragHandleRow } from '@sovereignfs/ui';"
              usage="Row wrapper with a drag handle that appears on hover. Attach dnd-kit sortable props via handleProps."
            >
              <div style={{ width: '100%' }}>
                {['First item', 'Second item', 'Third item'].map((label) => (
                  <DragHandleRow key={label}>
                    <div
                      style={{
                        padding: 'var(--sv-space-2) var(--sv-space-1)',
                        fontSize: 'var(--sv-font-size-sm)',
                        color: 'var(--sv-color-text-primary)',
                        borderBottom: '1px solid var(--sv-color-border)',
                      }}
                    >
                      {label}
                    </div>
                  </DragHandleRow>
                ))}
              </div>
            </ComponentCard>

            {/* GripIcon */}
            <ComponentCard
              name="GripIcon"
              importLine="import { GripIcon } from '@sovereignfs/ui';"
              usage="Six-dot drag-handle icon, sized via `size` (default 14). No baked-in pointer-events or color — DragHandleRow uses it internally; a floating, absolutely-positioned handle can use it directly."
            >
              <div style={{ color: 'var(--sv-color-text-muted)' }}>
                <GripIcon />
              </div>
            </ComponentCard>

            {/* StepStrip */}
            <ComponentCard
              name="StepStrip"
              importLine="import { StepStrip } from '@sovereignfs/ui';"
              usage="Horizontal connected-chip strip (a route/itinerary sequence) with an optional trailing add chip. Purely presentational — renderItem owns each chip's content, click handling, and any drag-reorder wiring (attach dnd-kit's useSortable the same way DragHandleRow's handleProps expects it)."
            >
              <StepStripDemo />
            </ComponentCard>

            {/* FileDropzone */}
            <ComponentCard
              name="FileDropzone"
              importLine="import { FileDropzone } from '@sovereignfs/ui';"
              usage="Styled drag-and-drop file picker — a dashed-border dropzone wrapping a visually-hidden native file input. Caller owns selected-file state and passes label/hint accordingly."
            >
              <FileDropzoneDemo />
            </ComponentCard>

            {/* ResponsiveSurface */}
            <ComponentCard
              name="ResponsiveSurface"
              importLine="import { ResponsiveSurface } from '@sovereignfs/ui';"
              usage="Renders an entirely different component tree below a breakpoint, not a CSS squeeze of the same one — only the active side is ever mounted. See also the useResponsiveLayout hook for non-JSX values."
            >
              <ResponsiveSurfaceDemo />
            </ComponentCard>

            {/* SwipableMobileCarousel */}
            <ComponentCard
              name="SwipableMobileCarousel"
              importLine="import { SwipableMobileCarousel, SwipableMobileCarouselSlide, SwipableMobileCarouselSlideHeader, SwipableMobileCarouselSlideBody } from '@sovereignfs/ui';"
              usage="Compound component for swiping between full-width slides. A Slide's Header/Footer always render; only Body's own loading prop gates its content, so a title can show immediately while the body's own fetch is still in flight. Owns mount-window/reorder mechanics only — never put cross-slide aggregation or a detail overlay inside a Slide."
            >
              <SwipableMobileCarouselDemo />
            </ComponentCard>

            {/* SwipableMobileCarouselDots */}
            <ComponentCard
              name="SwipableMobileCarouselDots"
              importLine="import { SwipableMobileCarouselDots } from '@sovereignfs/ui';"
              usage="A real, tappable, labeled slide indicator (role=tablist/tab) — standalone and reusable outside SwipableMobileCarousel too, and its default renderIndicator."
            >
              <SwipableMobileCarouselDotsDemo />
            </ComponentCard>

            {/* SwipeStack */}
            <ComponentCard
              name="SwipeStack"
              importLine="import { SwipeStack, SwipeStackCard } from '@sovereignfs/ui';"
              usage="Triage one card at a time by dragging left/right/up/down, plus an always-visible fallback button per configured direction wired to the identical commit path. Every direction is independently optional and has no baked-in meaning — the caller supplies label/icon and reacts to onSwipe; once triggered a direction removes the card for good, there is no reversible 'go back'."
            >
              <SwipeStackDemo />
            </ComponentCard>
          </div>
        </section>

        {/* ── Theming ──────────────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-12)' }}>
          <SectionHeader
            title="Tenant theming"
            subtitle="The identity is monochrome by default. Tenants add brand color by overriding --sv-color-accent."
          />
          <p
            style={{
              fontSize: 'var(--sv-font-size-sm)',
              color: 'var(--sv-color-text-muted)',
              marginBottom: 'var(--sv-space-4)',
            }}
          >
            Set via the Console → Instance identity section (or the{' '}
            <code style={{ fontFamily: ffm }}>/api/instance/</code> API). Plugin CSS does not need
            to change — all components read{' '}
            <code style={{ fontFamily: ffm }}>--sv-color-accent</code> from the cascade.
          </p>
          <Code>{`/* Operator CSS override — injected by InstanceProvider */
:root {
  --sv-color-accent:        #5c6bc0;  /* brand blue */
  --sv-color-accent-hover:  #3949ab;
  --sv-color-focus-ring:    #5c6bc0;
  --sv-color-text-on-accent: #ffffff; /* must contrast with accent */
}`}</Code>

          <DemoBox style={{ marginTop: 'var(--sv-space-4)' }}>
            <Button style={{ background: '#5c6bc0', borderColor: '#5c6bc0', color: '#fff' }}>
              Themed button
            </Button>
            <span
              style={{
                display: 'inline-block',
                fontFamily: ff,
                fontSize: 'var(--sv-font-size-caption)',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 'var(--sv-radius-sm)',
                background: '#e8eaf6',
                color: '#3949ab',
                border: '1px solid #c5cae9',
              }}
            >
              Owner
            </span>
            <span
              style={{
                fontFamily: ff,
                fontSize: 'var(--sv-font-size-caption)',
                color: 'var(--sv-color-text-muted)',
              }}
            >
              Components read the accent token — brand applied everywhere.
            </span>
          </DemoBox>
        </section>

        {/* ── Rules ────────────────────────────────────────────────────── */}
        <section style={{ marginBottom: 'var(--sv-space-8)' }}>
          <SectionHeader
            title="Design rules"
            subtitle="The short list of things that break dark mode or instance theming if ignored."
          />
          <div
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sv-space-5)' }}
          >
            <div
              style={{
                background: 'var(--sv-color-success-surface)',
                border: '1px solid var(--sv-color-success-border)',
                borderRadius: 'var(--sv-radius-lg)',
                padding: 'var(--sv-space-4)',
              }}
            >
              <p
                style={{
                  fontWeight: 600,
                  color: 'var(--sv-color-success-text)',
                  marginBottom: 'var(--sv-space-3)',
                  fontSize: 'var(--sv-font-size-sm)',
                }}
              >
                ✓ Do
              </p>
              <ul
                style={{
                  margin: 0,
                  padding: '0 0 0 var(--sv-space-4)',
                  fontSize: 'var(--sv-font-size-sm)',
                  color: 'var(--sv-color-text-primary)',
                  lineHeight: 1.8,
                }}
              >
                <li>
                  Use <code style={{ fontFamily: ffm }}>--sv-color-*</code> semantic tokens
                </li>
                <li>
                  Use <code style={{ fontFamily: ffm }}>--sv-space-*</code>,{' '}
                  <code style={{ fontFamily: ffm }}>--sv-radius-*</code> scale tokens
                </li>
                <li>
                  Use <code style={{ fontFamily: ffm }}>--sv-font-family</code> and{' '}
                  <code style={{ fontFamily: ffm }}>--sv-font-family-mono</code>
                </li>
                <li>
                  Import components from <code style={{ fontFamily: ffm }}>@sovereignfs/ui</code>
                </li>
                <li>
                  Use <code style={{ fontFamily: ffm }}>--sv-shadow-*</code> for elevation
                </li>
                <li>
                  Use <code style={{ fontFamily: ffm }}>--sv-border-width-hairline</code> instead of
                  a literal border width (RFC 0094)
                </li>
              </ul>
            </div>
            <div
              style={{
                background: 'var(--sv-color-error-surface)',
                border: '1px solid var(--sv-color-error-border)',
                borderRadius: 'var(--sv-radius-lg)',
                padding: 'var(--sv-space-4)',
              }}
            >
              <p
                style={{
                  fontWeight: 600,
                  color: 'var(--sv-color-error-text)',
                  marginBottom: 'var(--sv-space-3)',
                  fontSize: 'var(--sv-font-size-sm)',
                }}
              >
                ✗ Don't
              </p>
              <ul
                style={{
                  margin: 0,
                  padding: '0 0 0 var(--sv-space-4)',
                  fontSize: 'var(--sv-font-size-sm)',
                  color: 'var(--sv-color-text-primary)',
                  lineHeight: 1.8,
                }}
              >
                <li>
                  Hardcode hex values like <code style={{ fontFamily: ffm }}>#333</code>
                </li>
                <li>
                  Use primitive tokens like <code style={{ fontFamily: ffm }}>--sv-grey-900</code>{' '}
                  directly
                </li>
                <li>Use Tailwind classes or runtime CSS-in-JS</li>
                <li>
                  Import from an app (<code style={{ fontFamily: ffm }}>apps/</code>) — packages
                  never import apps
                </li>
                <li>
                  Override <code style={{ fontFamily: ffm }}>--sv-color-accent</code> from page CSS
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Story
// ---------------------------------------------------------------------------

const meta = {
  title: 'Overview',
  component: OverviewPage,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Complete reference for plugin developers — components, tokens, theming, and design rules in one page.',
      },
    },
  },
} satisfies Meta<typeof OverviewPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DesignSystem: Story = {};

function SettingsDialogExample() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>('profile');
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open settings</Button>
      <SettingsDialog
        open={open}
        onClose={() => setOpen(false)}
        active={active}
        onSelect={setActive}
        groups={[
          {
            id: 'you',
            sections: [
              { id: 'profile', label: 'Profile', icon: 'user', content: 'Your name and email.' },
              { id: 'security', label: 'Security', icon: 'shield', content: 'Your password.' },
            ],
          },
          {
            id: 'app',
            sections: [{ id: 'data', label: 'Data', icon: 'download', content: 'Your export.' }],
          },
        ]}
      />
    </>
  );
}
