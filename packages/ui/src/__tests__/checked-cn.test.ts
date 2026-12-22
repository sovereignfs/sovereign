import { describe, expect, it } from 'vitest';
import { cn } from '../lib/cn';

describe('class names in a test', () => {
  it('are joined, and an app’s own are left as they are', () => {
    expect(cn('ui:flex', false, undefined, 'mine')).toBe('ui:flex mine');
  });

  it('are refused when one undoes another, unless it is for another state', () => {
    expect(() => cn('ui:text-foreground', 'ui:text-destructive')).toThrow('ui:text-foreground');
    expect(cn('ui:bg-transparent', 'ui:hover:bg-accent')).toBe(
      'ui:bg-transparent ui:hover:bg-accent',
    );
  });
});
