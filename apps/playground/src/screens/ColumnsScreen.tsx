'use client';

import { useState } from 'react';
import { Item, PageContainer, PageHeader, Stack } from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import { sampleLists, type SampleItem } from '../sample';
import { ItemDetail } from './ItemDetail';
import { Items } from './Items';
import { SampleFrame } from './SampleFrame';

/** A column of lists beside the page, as Tusk's Desk has, which a phone has in the drawer; and coloured dots, as Waymark's trips have. */
export function ColumnsScreen({ state }: { state: StateId }) {
  const [open, setOpen] = useState<SampleItem | null>(null);
  const [list, setList] = useState('list-0');
  const lists = sampleLists(state);
  const name = lists.find((each) => each.id === list)?.name ?? 'To do';
  return (
    <SampleFrame
      screen="columns"
      state={state}
      dots
      secondary={{
        label: 'Lists here',
        content: (close) => (
          <PageContainer padding="sm" maxWidth="full">
            <Stack gap="xs">
              {lists.map((each) => (
                <Item
                  key={each.id}
                  title={each.name}
                  trailing={each.open}
                  onClick={() => {
                    setList(each.id);
                    close();
                  }}
                />
              ))}
            </Stack>
          </PageContainer>
        ),
      }}
      detail={open ? <ItemDetail item={open} onClose={() => setOpen(null)} /> : undefined}
    >
      <PageContainer>
        <Stack gap="lg">
          <PageHeader title={name} />
          <Items state={state} onOpen={setOpen} />
        </Stack>
      </PageContainer>
    </SampleFrame>
  );
}
