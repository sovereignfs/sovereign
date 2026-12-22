'use client';

import {
  Alert,
  Badge,
  Button,
  EmptyState,
  List,
  ListRow,
  Row,
  Skeleton,
  Stack,
} from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import { sampleItems, type SampleItem } from '../sample';

/** A list of things in each state it can be in: being read, not read, empty, or there. */
export function Items({
  state,
  limit,
  onOpen,
}: {
  state: StateId;
  limit?: number;
  onOpen: (item: SampleItem) => void;
}) {
  if (state === 'loading')
    return (
      <div aria-busy="true" aria-label="Reading your list">
        <List>
          {Array.from({ length: limit ?? 6 }, (_, at) => (
            <ListRow
              key={at}
              title={<Skeleton shape="text" width={`${40 + ((at * 17) % 35)}%`} />}
              description={<Skeleton shape="text" width={`${25 + ((at * 23) % 30)}%`} />}
            />
          ))}
        </List>
      </div>
    );
  if (state === 'error')
    return (
      <Stack>
        <Alert variant="error" heading="Your list could not be read">
          The server did not answer. What you had is safe.
        </Alert>
        <Row>
          <Button variant="secondary">Try again</Button>
        </Row>
      </Stack>
    );
  const items = sampleItems(state).slice(0, limit);
  if (items.length === 0)
    return (
      <EmptyState
        icon="list-todo"
        heading="Nothing to do"
        description="Add the first thing, and it shows here."
        action={<Button>Add something</Button>}
      />
    );
  return (
    <List>
      {items.map((item) => (
        <ListRow
          key={item.id}
          title={item.title}
          description={item.description}
          truncate={state === 'long'}
          actions={
            <>
              {item.done ? <Badge status="active">Done</Badge> : null}
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Open ${item.title}`}
                onClick={() => onOpen(item)}
              >
                Open
              </Button>
            </>
          }
        />
      ))}
    </List>
  );
}
