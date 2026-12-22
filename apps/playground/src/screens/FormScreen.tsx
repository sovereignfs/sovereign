'use client';

import { useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  FileDropzone,
  FormField,
  FormLayout,
  Grid,
  Input,
  PageContainer,
  PageHeader,
  RadioGroup,
  Section,
  Select,
  Stack,
  Textarea,
} from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import { LONG_NAME, samplePerson } from '../sample';
import { SampleFrame } from './SampleFrame';

/** A page that is one long form in parts, as an app's _New trip_ or _Edit account_ is. */
export function FormScreen({ state }: { state: StateId }) {
  const empty = state === 'empty' || state === 'error';
  const wrong = state === 'error' ? { error: 'Fill this in.' } : {};
  const person = samplePerson(state);
  const [date, setDate] = useState<Date | null>(empty ? null : new Date(2026, 11, 22));
  const [who, setWho] = useState('me');
  const [agreed, setAgreed] = useState(!empty);
  return (
    <SampleFrame screen="form" state={state}>
      <PageContainer maxWidth="sm">
        <Stack gap="2xl">
          <PageHeader title="New trip" description="You can change all of it later." />
          <FormLayout
            onSubmit={(event) => event.preventDefault()}
            actions={
              <>
                <Button type="submit" loading={state === 'loading'}>
                  Make the trip
                </Button>
                <Button variant="ghost">Cancel</Button>
              </>
            }
            message={
              state === 'error' ? (
                <Alert variant="error">Two things still need filling in.</Alert>
              ) : null
            }
          >
            <Section title="The trip">
              <FormField label="Name" required {...wrong}>
                {(field) => <Input {...field} defaultValue={empty ? '' : 'Porto'} />}
              </FormField>
              <Grid columns={2} gap="lg">
                <FormField label="First day" {...wrong}>
                  {() => <DatePicker aria-label="First day" value={date} onChange={setDate} />}
                </FormField>
                <FormField label="Currency">
                  {(field) => (
                    <Select {...field}>
                      <option>Euro</option>
                      <option>Pound</option>
                    </Select>
                  )}
                </FormField>
              </Grid>
              <FormField
                label="Notes"
                hint={state === 'long' ? LONG_NAME : 'Only you can read these.'}
              >
                {(field) => <Textarea {...field} defaultValue={empty ? '' : person.name} />}
              </FormField>
            </Section>
            <Section title="Who is going" description="Everyone gets a message." divided>
              <RadioGroup
                aria-label="Who is going"
                value={who}
                onChange={setWho}
                items={[
                  { value: 'me', label: 'Only me' },
                  { value: 'us', label: state === 'long' ? LONG_NAME : 'Everyone at home' },
                ]}
              />
              <FileDropzone
                ariaLabel="Ticket"
                label="Choose a ticket"
                hint="or drop it here"
                onFileSelect={() => undefined}
              />
              <Checkbox label="Remind me the day before" checked={agreed} onChange={setAgreed} />
            </Section>
          </FormLayout>
        </Stack>
      </PageContainer>
    </SampleFrame>
  );
}
