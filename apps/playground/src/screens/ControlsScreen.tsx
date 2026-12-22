'use client';

import { useState } from 'react';
import {
  Badge,
  Button,
  ButtonGroup,
  ButtonLink,
  Checkbox,
  Combobox,
  CopyButton,
  CurrencyInput,
  DatePicker,
  DateRangePicker,
  Icon,
  IconPicker,
  Input,
  InputGroup,
  InputOTP,
  PageContainer,
  PageHeader,
  Pagination,
  Progress,
  QuantityStepper,
  RadioGroup,
  Row,
  Section,
  SegmentedControl,
  Separator,
  Select,
  Slider,
  Stack,
  StatusBadge,
  SuggestionInput,
  Tabs,
  TagInput,
  Toggle,
  ToggleButton,
  ToggleButtonGroup,
  type ButtonSize,
  type DateRange,
  type IconName,
} from '@sovereignfs/ui';
import type { StateId } from '../catalogue';
import { LONG_NAME } from '../sample';
import { SampleFrame } from './SampleFrame';

const nothing = () => undefined;
const SIZES: ButtonSize[] = ['sm', 'md', 'lg'];
const VIEWS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label) => ({
  label,
  value: label.toLowerCase(),
  disabled: label === 'Sun',
}));

/**
 * Every control beside the others it is used with. A control can be right alone and wrong in a row: each row here is one height, on one
 * line. _Loading_ is the buttons' busy form and the rest unavailable; _Empty_ has nothing chosen.
 */
export function ControlsScreen({ state }: { state: StateId }) {
  const busy = state === 'loading';
  const empty = state === 'empty' || state === 'error';
  const word = state === 'long' ? LONG_NAME : 'Groceries';
  const [view, setView] = useState('day');
  const [date, setDate] = useState<Date | null>(empty ? null : new Date(2026, 11, 22));
  const [range, setRange] = useState<DateRange>(
    empty ? { start: null, end: null } : { start: '2026-12-22', end: '2026-12-28' },
  );
  const [list, setList] = useState<string | null>(empty ? null : 'one');
  const [cents, setCents] = useState<number | null>(empty ? null : 1250);
  const [tags, setTags] = useState(
    empty
      ? []
      : state === 'many'
        ? Array.from({ length: 14 }, (_, at) => `tag ${at + 1}`)
        : ['home', 'soon'],
  );
  const [icon, setIcon] = useState<IconName | null>(empty ? null : 'house');
  const [text, setText] = useState(empty ? '' : word);
  const [count, setCount] = useState(2);
  const [on, setOn] = useState(true);
  const [code, setCode] = useState(empty ? '' : '482');
  const [days, setDays] = useState(empty ? [] : ['mon', 'thu']);
  const [page, setPage] = useState(3);
  const [level, setLevel] = useState(40);
  return (
    <SampleFrame screen="controls" state={state}>
      <PageContainer>
        <Stack gap="2xl">
          <PageHeader title="Controls" description="Each row is one height, on one line." />
          <Section title="Buttons">
            {SIZES.map((size) => (
              <Row key={size}>
                <Button size={size} loading={busy}>
                  Save
                </Button>
                <Button size={size} variant="secondary" disabled={busy}>
                  <Icon name="plus" size="sm" aria-hidden /> Add
                </Button>
                <Button size={size} variant="secondary" disabled={busy}>
                  {state === 'long' ? LONG_NAME : 'Cancel'}
                </Button>
                <Button size={size} variant="ghost" disabled={busy}>
                  Skip
                </Button>
                <Button size={size} variant="destructive" disabled={busy}>
                  Delete
                </Button>
                <ButtonLink size={size} variant="secondary" href="#link">
                  A link
                </ButtonLink>
                <Button
                  size={size}
                  variant="secondary"
                  iconOnly
                  aria-label="Search"
                  disabled={busy}
                >
                  <Icon name="search" size="sm" aria-hidden />
                </Button>
              </Row>
            ))}
          </Section>
          <Section title="In a toolbar">
            <Row wrap={false}>
              <InputGroup start={<Icon name="search" size="sm" aria-hidden />}>
                <Input
                  type="search"
                  aria-label="Search"
                  placeholder="Search"
                  defaultValue={empty ? '' : word}
                  disabled={busy}
                  aria-invalid={state === 'error'}
                />
              </InputGroup>
              <Select aria-label="Sort" disabled={busy}>
                <option>Newest first</option>
                <option>By name</option>
              </Select>
              <Button disabled={busy}>Add</Button>
            </Row>
            <Row>
              <SegmentedControl aria-label="View" value={view} onChange={setView} options={VIEWS} />
              <SegmentedControl
                aria-label="View, small"
                size="sm"
                value={view}
                onChange={setView}
                options={VIEWS}
              />
              <ButtonGroup aria-label="Move">
                <Button variant="secondary">Back</Button>
                <Button variant="secondary">Next</Button>
              </ButtonGroup>
              <ToggleButton pressed={on} onPressedChange={setOn} disabled={busy}>
                Only mine
              </ToggleButton>
              <Separator orientation="vertical" />
              <CopyButton text="sample" label="Copy link" />
              <QuantityStepper aria-label="How many" value={count} onChange={setCount} />
              <Toggle aria-label="On" checked={on} onChange={setOn} disabled={busy} />
              <Badge status="active">Done</Badge>
              <StatusBadge status="synced" />
            </Row>
            <Tabs aria-label="Views" items={VIEWS} value={view} onChange={setView} />
          </Section>
          <Section title="Choosing">
            <Row>
              <DatePicker aria-label="Day" value={date} onChange={setDate} disabled={busy} />
              <DateRangePicker
                aria-label="Days"
                value={range}
                onChange={setRange}
                disabled={busy}
              />
              <Combobox
                aria-label="List"
                value={list}
                onChange={setList}
                disabled={busy}
                options={[
                  { value: 'one', label: word },
                  { value: 'two', label: 'Home' },
                ]}
              />
              <IconPicker
                aria-label="Icon"
                value={icon}
                onChange={setIcon}
                disabled={busy}
                options={['house', 'bell', 'package', 'folder']}
              />
            </Row>
            <Row>
              <CurrencyInput
                aria-label="Amount"
                valueCents={cents}
                onValueChange={setCents}
                disabled={busy}
              />
              <SuggestionInput
                aria-label="Thing"
                value={text}
                onChange={setText}
                onSelect={nothing}
                options={[]}
                disabled={busy}
              />
              <TagInput
                aria-label="Tags"
                value={tags}
                onChange={setTags}
                disabled={busy}
                {...(state === 'error' ? { error: 'Choose at least one.' } : {})}
              />
            </Row>
            <Row>
              <InputOTP
                aria-label="Code"
                value={code}
                onChange={setCode}
                disabled={busy}
                aria-invalid={state === 'error'}
              />
              <ToggleButtonGroup
                aria-label="Repeat on"
                value={days}
                onChange={setDays}
                options={DAYS}
              />
              <InputGroup end="kg">
                <Input
                  aria-label="Weight in kg"
                  inputMode="decimal"
                  defaultValue={empty ? '' : '72'}
                  disabled={busy}
                />
              </InputGroup>
            </Row>
            <Row gap="lg">
              <Checkbox label="Remind me" checked={on} onChange={setOn} disabled={busy} />
              <RadioGroup
                aria-label="How often"
                value={view}
                onChange={setView}
                items={VIEWS}
                disabled={busy}
              />
            </Row>
            <Slider aria-label="Level" min={0} max={100} value={level} onChange={setLevel} />
            <Progress label="Copied" value={level} />
          </Section>
          <Pagination page={page} totalPages={state === 'many' ? 40 : 6} onChange={setPage} />
        </Stack>
      </PageContainer>
    </SampleFrame>
  );
}
