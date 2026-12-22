'use client';

import {
  Alert,
  Button,
  HeaderFooterLayout,
  PageContainer,
  Row,
  Spinner,
  Textarea,
  Typography,
} from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import { LONG_NAME, sampleItems } from '../sample';
import { SampleFrame } from './SampleFrame';

/**
 * A page that is one area to the edges, such as Waymark's map, Fjord's editor or a board: its own bar, then everything that is left of the
 * screen. The frame's header, sidebar and footer stay.
 */
export function AreaScreen({ state }: { state: StateId }) {
  const text = sampleItems(state)
    .map((item) => `${item.title}\n${item.description}`)
    .join('\n\n');
  return (
    <SampleFrame screen="area" state={state}>
      <HeaderFooterLayout
        headerHeight="auto"
        header={
          <PageContainer padding="sm" maxWidth="full">
            <Row justify="between" wrap={false}>
              <Typography variant="h4" as="h1">
                {state === 'long' ? LONG_NAME : 'Notes'}
              </Typography>
              <Button size="sm">Share</Button>
            </Row>
          </PageContainer>
        }
      >
        {state === 'loading' ? (
          <Row justify="center">
            <Spinner label="Opening" />
          </Row>
        ) : state === 'error' ? (
          <PageContainer>
            <Alert variant="error">This page could not be opened.</Alert>
          </PageContainer>
        ) : (
          <Textarea
            key={state}
            aria-label="Notes"
            defaultValue={text}
            placeholder="Write something"
            rows={40}
          />
        )}
      </HeaderFooterLayout>
    </SampleFrame>
  );
}
