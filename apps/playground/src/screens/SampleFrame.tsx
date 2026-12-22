'use client';

import { useState, type ReactNode } from 'react';
import {
  AppFrame,
  AppsLauncher,
  Button,
  Dialog,
  FormField,
  FormLayout,
  Icon,
  Input,
  NotificationsPanel,
  UserMenu,
  Wordmark,
  type AppFrameSecondary,
} from '@sovereignfs/ui';
import { addressOf, type ScreenId, type StateId } from '../catalogue';
import { sampleLists, samplePerson } from '../sample';

const nothing = () => undefined;

/**
 * The one frame, filled as an app of the suite fills it: its wordmark, its places and the person's lists at the side, the launcher, the
 * bell and the avatar's menu, and a phone's footer. Every screen is inside it.
 */
export function SampleFrame({
  screen,
  state,
  dots = false,
  secondary,
  detail,
  children,
}: {
  screen: ScreenId;
  state: StateId;
  /** The person's lists by a coloured dot and not an icon. */
  dots?: boolean;
  secondary?: AppFrameSecondary;
  detail?: ReactNode;
  children: ReactNode;
}) {
  const [naming, setNaming] = useState(false);
  const person = samplePerson(state);
  const to = (id: ScreenId) => addressOf(id, state);
  return (
    <AppFrame
      appId="playground"
      name="Sample"
      pageKind={screen}
      brand={<Wordmark name="Sample" href={to('base')} />}
      blocks={[
        {
          id: 'places',
          items: [
            {
              id: 'home',
              label: 'Home',
              icon: 'house',
              href: to('base'),
              active: screen === 'base',
            },
            {
              id: 'list',
              label: 'To do',
              icon: 'list-todo',
              href: to('list'),
              active: screen === 'list',
            },
          ],
        },
        {
          id: 'lists',
          heading: 'My lists',
          items: sampleLists(state).map((list) => ({
            id: list.id,
            label: list.name,
            ...(dots ? { dot: list.colour } : { icon: 'folder' as const, iconColor: list.colour }),
            count: list.open,
            href: to('list'),
          })),
          action: { label: 'New list', onClick: () => setNaming(true) },
        },
      ]}
      launcher={
        <AppsLauncher
          items={[
            {
              key: 'sample',
              label: 'Sample',
              icon: <Icon name="list-todo" aria-hidden />,
              href: to('base'),
            },
          ]}
        />
      }
      notifications={
        <NotificationsPanel
          unreadCount={state === 'many' ? 120 : 1}
          items={[
            {
              id: 'one',
              icon: <Icon name="bell" aria-hidden />,
              title: 'Anna shared a list with you',
              timeLabel: '2 min ago',
              read: false,
              onDismiss: nothing,
            },
          ]}
        />
      }
      avatarMenu={
        <UserMenu
          {...person}
          size="sm"
          items={[
            { label: 'Settings', icon: 'settings', href: to('settings') },
            { label: 'Sign out', icon: 'log-out', onSelect: nothing, destructive: true },
          ]}
        />
      }
      footer={{
        leftIcons: [
          {
            icon: <Icon name="house" size="md" aria-hidden />,
            label: 'Home',
            href: to('base'),
            active: screen === 'base',
          },
        ],
        rightIcons: [
          {
            icon: <Icon name="settings" size="md" aria-hidden />,
            label: 'Settings',
            href: to('settings'),
            active: screen === 'settings',
          },
        ],
      }}
      {...(secondary ? { secondary } : {})}
      {...(detail ? { detail } : {})}
    >
      {children}
      <Dialog open={naming} onClose={() => setNaming(false)} aria-label="New list" title="New list">
        <FormLayout
          onSubmit={(event) => {
            event.preventDefault();
            setNaming(false);
          }}
          actions={<Button type="submit">Make the list</Button>}
        >
          <FormField label="Name">{(field) => <Input {...field} autoComplete="off" />}</FormField>
        </FormLayout>
      </Dialog>
    </AppFrame>
  );
}
