import { createCn } from 'cn/engine';
import tables from './cn-tables';

const merge = createCn(tables);

/** What stands in for `lib/cn.ts` in every test: the same, and an error when one class of ours would undo another. */
export function cn(...names: (string | false | null | undefined)[]): string {
  const joined = names.filter(Boolean).join(' ');
  const kept = new Set(merge(joined).split(/\s+/));
  const undone = joined.split(/\s+/).filter((name) => name !== '' && !kept.has(name));
  if (undone.length > 0) {
    throw new Error(`Another class on the same element sets what ${undone.join(', ')} sets`);
  }
  return joined;
}
