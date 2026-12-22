'use client';

import { useState } from 'react';
import {
  Accordion,
  Alert,
  Breadcrumb,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Grid,
  Icon,
  Input,
  Menu,
  NavTabs,
  PageContainer,
  PageHeader,
  Pagination,
  Row,
  Section,
  Select,
  Spinner,
  Stack,
  StatusBadge,
  Typography,
} from '@sovereignfs/ui';
import { addressOf, type StateId } from '../catalogue';
import { sampleItems, type SampleItem } from '../sample';
import { SampleFrame } from './SampleFrame';

/** A page of figures and a table under tabs, as Ledger's and Wallet's accounts are, with a menu and a question asked before deleting. */
export function TableScreen({ state }: { state: StateId }) {
  const [page, setPage] = useState(1);
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  const rows = sampleItems(state).slice(0, 20);
  return (
    <SampleFrame screen="table" state={state}>
      <PageContainer maxWidth="lg">
        <Stack gap="xl">
          <Breadcrumb
            items={[{ label: 'Home', href: addressOf('base', state) }, { label: 'Money' }]}
          />
          <PageHeader
            title="Money"
            description="What came in and what went out."
            action={
              <Row wrap={false}>
                <Button>Add</Button>
                <Menu
                  aria-label="More"
                  align="right"
                  open={menu}
                  onClose={() => setMenu(false)}
                  trigger={
                    <Button
                      variant="secondary"
                      iconOnly
                      aria-label="More"
                      onClick={() => setMenu(!menu)}
                    >
                      <Icon name="ellipsis-vertical" size="sm" aria-hidden />
                    </Button>
                  }
                  items={[
                    { label: 'Export', icon: 'download' },
                    { type: 'separator' },
                    {
                      label: 'Delete all',
                      icon: 'trash-2',
                      destructive: true,
                      onSelect: () => setAsking(true),
                    },
                  ]}
                />
              </Row>
            }
          />
          <NavTabs
            aria-label="Money"
            items={[
              { label: 'Payments', href: addressOf('table', state), active: true },
              { label: 'Accounts', href: '#accounts' },
              { label: 'Budgets', href: '#budgets' },
            ]}
          />
          <Grid columns="auto">
            {['Came in', 'Went out', 'Left'].map((name, at) => (
              <Card key={name}>
                <Typography variant="caption">{name}</Typography>
                <Typography variant="h2" as="p">
                  € {(state === 'many' ? 1204999 : 1200) * (at + 1)}.00
                </Typography>
              </Card>
            ))}
          </Grid>
          <Row wrap={false}>
            <Input type="search" aria-label="Search" placeholder="Search" />
            <Select aria-label="Month">
              <option>December</option>
              <option>November</option>
            </Select>
          </Row>
          {state === 'loading' ? (
            <Row justify="center">
              <Spinner label="Reading payments" />
            </Row>
          ) : state === 'error' ? (
            <Alert variant="error" heading="The payments could not be read">
              Try again in a moment.
            </Alert>
          ) : rows.length === 0 ? (
            <EmptyState
              icon="database"
              heading="No payments yet"
              description="Add the first one."
            />
          ) : (
            <DataTable<SampleItem>
              data={rows}
              getRowKey={(row) => row.id}
              columns={[
                { key: 'title', header: 'What', sortable: true, render: (row) => row.title },
                { key: 'note', header: 'Note', render: (row) => row.description },
                {
                  key: 'state',
                  header: 'State',
                  render: (row) => <StatusBadge status={row.done ? 'synced' : 'draft'} />,
                },
                {
                  key: 'amount',
                  header: 'Amount',
                  align: 'end',
                  sortable: true,
                  sortValue: (row) => row.title.length,
                  render: (row) => `€ ${row.title.length * 3}.00`,
                },
              ]}
            />
          )}
          <Pagination page={page} totalPages={4} onChange={setPage} />
          <Section title="Questions">
            <Accordion
              type="single"
              openIds={open}
              onOpenIdsChange={setOpen}
              items={[
                { id: 'a', trigger: 'Who can see this?', content: 'Only you.' },
                { id: 'b', trigger: 'Can I take it with me?', content: 'Yes, as one archive.' },
              ]}
            />
          </Section>
        </Stack>
      </PageContainer>
      <ConfirmDialog
        open={asking}
        title="Delete every payment?"
        message="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => setAsking(false)}
        onClose={() => setAsking(false)}
      />
    </SampleFrame>
  );
}
