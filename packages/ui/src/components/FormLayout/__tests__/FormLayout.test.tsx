// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { FormLayout } from '../FormLayout';

afterEach(cleanup);

/** Classes are unhashed under Vitest, so they are compared whole: `gapMd` is not `md`. */
const classes = (element: Element) => element.className.split(/\s+/).filter(Boolean);

describe('FormLayout', () => {
  it('puts the fields, then the buttons, then the message', () => {
    render(
      <FormLayout
        aria-label="Name"
        method="post"
        actions={<button type="submit">Save</button>}
        message={<p>Saved.</p>}
      >
        <input aria-label="Name" />
      </FormLayout>,
    );
    const form = screen.getByRole('form', { name: 'Name' });
    expect(form.getAttribute('method')).toBe('post');
    expect([...form.children].map((child) => child.tagName)).toEqual(['INPUT', 'DIV', 'P']);
    expect(classes(form)).toEqual(['form']);
  });

  it('has no empty row when there are no buttons, which would leave a gap', () => {
    render(
      <FormLayout aria-label="Name" actions={null}>
        <input aria-label="Name" />
      </FormLayout>,
    );
    expect(screen.getByRole('form', { name: 'Name' }).children).toHaveLength(1);
  });

  it('is sent as any form is', () => {
    let sent = 0;
    render(
      <FormLayout
        onSubmit={(event) => {
          event.preventDefault();
          sent += 1;
        }}
        actions={<button type="submit">Save</button>}
      />,
    );
    screen.getByRole('button', { name: 'Save' }).click();
    expect(sent).toBe(1);
  });
});
