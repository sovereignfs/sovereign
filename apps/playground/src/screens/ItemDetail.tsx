import {
  Button,
  FormField,
  FormLayout,
  Input,
  PageContainer,
  PageHeader,
  Stack,
  Textarea,
} from '@sovereignfs/ui';
import type { SampleItem } from '../sample';

/** The right column: one thing, beside the page on a wide screen and in place of it on a phone. */
export function ItemDetail({ item, onClose }: { item: SampleItem; onClose: () => void }) {
  return (
    <PageContainer padding="sm" maxWidth="full">
      <Stack gap="lg">
        <PageHeader title={item.title} headingLevel={2} onClose={onClose} />
        <FormLayout
          key={item.id}
          onSubmit={(event) => {
            event.preventDefault();
            onClose();
          }}
          actions={<Button type="submit">Save</Button>}
        >
          <FormField label="Title">
            {(field) => <Input {...field} defaultValue={item.title} />}
          </FormField>
          <FormField label="Notes">
            {(field) => <Textarea {...field} defaultValue={item.description} rows={4} />}
          </FormField>
        </FormLayout>
      </Stack>
    </PageContainer>
  );
}
