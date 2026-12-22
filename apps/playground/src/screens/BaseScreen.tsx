'use client';

import { useState } from 'react';
import {
  Button,
  Card,
  Grid,
  PageContainer,
  PageHeader,
  Section,
  Stack,
  Typography,
} from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import { sampleLists, type SampleItem } from '../sample';
import { ItemDetail } from './ItemDetail';
import { Items } from './Items';
import { SampleFrame } from './SampleFrame';

/** An app's home: a title and its one action, what is next, and the ways into the rest. */
export function BaseScreen({ state }: { state: StateId }) {
  const [open, setOpen] = useState<SampleItem | null>(null);
  const lists = sampleLists(state);
  return (
    <SampleFrame
      screen="base"
      state={state}
      detail={open ? <ItemDetail item={open} onClose={() => setOpen(null)} /> : undefined}
    >
      <PageContainer>
        <Stack gap="2xl">
          <PageHeader
            title="Home"
            description="What is next, and your lists."
            action={<Button>Add something</Button>}
          />
          <Section title="Next">
            <Items state={state} limit={4} onOpen={setOpen} />
          </Section>
          {lists.length > 0 ? (
            <Section title="My lists">
              <Grid columns="auto" as="ul">
                {lists.map((list) => (
                  <Card key={list.id} as="li">
                    <Typography variant="h4" as="h3">
                      {list.name}
                    </Typography>
                    <Typography variant="caption">{list.open} still open</Typography>
                  </Card>
                ))}
              </Grid>
            </Section>
          ) : null}
        </Stack>
      </PageContainer>
    </SampleFrame>
  );
}
