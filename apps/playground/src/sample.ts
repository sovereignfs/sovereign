import type { StateId } from './catalogue';

/** Sample data for every screen: nothing here is anyone's, and nothing is stored. */

export interface SampleItem {
  id: string;
  title: string;
  description: string;
  done: boolean;
}
export interface SampleList {
  id: string;
  name: string;
  colour: string;
  open: number;
}

export const LONG_NAME =
  'Everything still to be arranged before the whole family arrives at the end of the month';
/** One word with nowhere to break: what pushes a row wider than its page. */
export const LONG_WORD =
  'https://example.org/a/very/long/address/that/has/no/space/in/it/at/all/2026';

const TITLES = [
  ['Book the train', 'Two seats, the morning one'],
  ['Water the plants', 'Every Tuesday'],
  ['Send the invoice', 'Due on Friday'],
  ['Call the plumber', 'The kitchen tap again'],
  ['Return the library books', 'Three of them'],
  ['Choose a present for Anna', 'Under 30 euros'],
] as const;
const LISTS = [
  ['Groceries', '#2563eb'],
  ['Home', '#d97706'],
  ['Trip to Porto', '#059669'],
] as const;

export function sampleItems(state: StateId): SampleItem[] {
  if (state === 'empty' || state === 'loading' || state === 'error') return [];
  return Array.from({ length: state === 'many' ? 200 : TITLES.length }, (_, at) => {
    const [title, description] = TITLES[at % TITLES.length] ?? TITLES[0];
    return {
      id: `item-${at}`,
      title: state === 'long' ? `${title}: ${LONG_NAME}` : title,
      description: state === 'long' ? LONG_WORD : description,
      done: at % 4 === 1,
    };
  });
}

export function sampleLists(state: StateId): SampleList[] {
  if (state === 'empty' || state === 'loading' || state === 'error') return [];
  return Array.from({ length: state === 'many' ? 40 : LISTS.length }, (_, at) => {
    const [name, colour] = LISTS[at % LISTS.length] ?? LISTS[0];
    return {
      id: `list-${at}`,
      name:
        state === 'long' ? `${name}, ${LONG_NAME}` : state === 'many' ? `${name} ${at + 1}` : name,
      colour,
      open: state === 'many' ? 1200 + at : at * 4 + 3,
    };
  });
}

export const samplePerson = (state: StateId) =>
  state === 'long'
    ? {
        name: 'Maximiliana Wolfeschlegelsteinhausen-Bergerdorff',
        email: 'maximiliana.wolfeschlegelsteinhausen@a-rather-long-domain.example.org',
      }
    : { name: 'Sam Rivera', email: 'sam@example.org' };
