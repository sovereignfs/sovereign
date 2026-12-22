'use client';

import { useState } from 'react';
import {
  Button,
  Input,
  PageContainer,
  PageHeader,
  Row,
  SegmentedControl,
  Stack,
} from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import type { SampleItem } from '../sample';
import { ItemDetail } from './ItemDetail';
import { Items } from './Items';
import { SampleFrame } from './SampleFrame';

/** One list: a way to narrow it, and its rows. Opening one shows it in the right column. */
export function ListScreen({ state }: { state: StateId }) {
  const [open, setOpen] = useState<SampleItem | null>(null);
  const [shown, setShown] = useState<'all' | 'open'>('all');
  return (
    <SampleFrame
      screen="list"
      state={state}
      detail={open ? <ItemDetail item={open} onClose={() => setOpen(null)} /> : undefined}
    >
      <PageContainer>
        <Stack gap="lg">
          <PageHeader title="To do" action={<Button>Add something</Button>} />
          <Row justify="between" wrap={false}>
            <Input type="search" aria-label="Search" placeholder="Search" />
            <SegmentedControl
              aria-label="Show"
              value={shown}
              onChange={setShown}
              options={[
                { value: 'all', label: 'All' },
                { value: 'open', label: 'Open' },
              ]}
            />
          </Row>
          <Items state={state} onOpen={setOpen} />
        </Stack>
      </PageContainer>
    </SampleFrame>
  );
}
