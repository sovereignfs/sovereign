// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FormField } from '../../FormField/FormField';
import { Input } from '../../Input/Input';
import { InputGroup } from '../InputGroup';

afterEach(cleanup);

describe('InputGroup', () => {
  it('shows what is beside the field, which keeps its own label and error', () => {
    render(
      <FormField label="Weight in kg" error="Give a weight">
        {(field) => (
          <InputGroup end="kg">
            <Input {...field} />
          </InputGroup>
        )}
      </FormField>,
    );
    const input = screen.getByLabelText('Weight in kg');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.nextElementSibling?.textContent).toBe('kg');
  });

  it('leaves no empty place for a side that is not given', () => {
    const { container } = render(
      <InputGroup>
        <Input aria-label="Name" />
      </InputGroup>,
    );
    expect(container.querySelectorAll('span')).toHaveLength(0);
  });
});
