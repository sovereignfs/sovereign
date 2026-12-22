'use client';

import { useState } from 'react';
import {
  Alert,
  Button,
  FormField,
  FormLayout,
  Input,
  List,
  ListRow,
  PageContainer,
  PageHeader,
  Section,
  Select,
  SettingsDialog,
  Spinner,
  Stack,
  Toggle,
} from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import { samplePerson } from '../sample';
import { Items } from './Items';
import { SampleFrame } from './SampleFrame';

function Profile({ state }: { state: StateId }) {
  const person = samplePerson(state);
  const empty = state === 'empty';
  return (
    <FormLayout
      onSubmit={(event) => event.preventDefault()}
      actions={
        <Button type="submit" loading={state === 'loading'}>
          Save
        </Button>
      }
      message={
        state === 'error' ? (
          <Alert variant="error">Your name could not be saved. Try again in a moment.</Alert>
        ) : null
      }
    >
      <FormField
        label="Name"
        hint="Shown to people you share with."
        {...(empty ? { error: 'Enter your name.' } : {})}
      >
        {(field) => <Input {...field} defaultValue={empty ? '' : person.name} />}
      </FormField>
      <FormField label="Email">
        {(field) => <Input {...field} type="email" defaultValue={person.email} />}
      </FormField>
      <FormField label="Language">
        {(field) => (
          <Select {...field} defaultValue="en">
            <option value="en">English</option>
            <option value="pt">Português</option>
          </Select>
        )}
      </FormField>
    </FormLayout>
  );
}

function Notifications() {
  const [email, setEmail] = useState(true);
  const [push, setPush] = useState(false);
  return (
    <List>
      <ListRow
        title="Email"
        description="A summary each morning"
        actions={<Toggle aria-label="Email" checked={email} onChange={setEmail} />}
      />
      <ListRow
        title="This device"
        description="As it happens"
        actions={<Toggle aria-label="This device" checked={push} onChange={setPush} />}
      />
    </List>
  );
}

function Data() {
  return (
    <Stack gap="xl">
      <Section
        title="Export"
        description="One archive with everything you have here."
        headingLevel={3}
      >
        <Stack align="start">
          <Button variant="secondary">Make an export</Button>
        </Stack>
      </Section>
      <Section
        title="Delete the account"
        description="This cannot be undone."
        headingLevel={3}
        divided
      >
        <Stack align="start">
          <Button variant="destructive">Delete the account</Button>
        </Stack>
      </Section>
    </Stack>
  );
}

/** Settings as the suite shows them: one dialog over the page it was opened from, and the whole screen on a phone. */
export function SettingsScreen({ state }: { state: StateId }) {
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  return (
    <SampleFrame screen="settings" state={state}>
      <PageContainer>
        <Stack gap="xl">
          <PageHeader
            title="Home"
            action={
              <Button variant="secondary" onClick={() => setOpen(true)}>
                Open settings
              </Button>
            }
          />
          <Items state={state === 'loading' ? 'typical' : state} onOpen={() => undefined} />
        </Stack>
      </PageContainer>
      <SettingsDialog
        open={open}
        onClose={() => setOpen(false)}
        size="fixed"
        active={active}
        onSelect={setActive}
        groups={[
          {
            id: 'you',
            sections: [
              { id: 'profile', label: 'Profile', icon: 'user', content: <Profile state={state} /> },
              {
                id: 'notifications',
                label: 'Notifications',
                icon: 'bell',
                content: <Notifications />,
              },
            ],
          },
          {
            id: 'app',
            sections: [
              {
                id: 'data',
                label: 'Data',
                icon: 'database',
                content: state === 'loading' ? <Spinner label="Reading your data" /> : <Data />,
              },
            ],
          },
        ]}
      />
    </SampleFrame>
  );
}
