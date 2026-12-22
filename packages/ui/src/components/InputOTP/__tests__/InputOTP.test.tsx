// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FormField } from '../../FormField/FormField';
import { InputOTP } from '../InputOTP';

const box = (at: number) => screen.getByLabelText(`Digit ${at}`) as HTMLInputElement;

function Code({ start = '', onComplete }: { start?: string; onComplete?: (code: string) => void }) {
  const [code, setCode] = useState(start);
  return <InputOTP aria-label="Code" value={code} onChange={setCode} onComplete={onComplete} />;
}
const typed = () => [1, 2, 3, 4, 5, 6].map((at) => box(at).value).join('');

afterEach(cleanup);

describe('InputOTP', () => {
  it('goes on as digits are typed, takes nothing else, and says when it is whole', () => {
    const complete = vi.fn();
    render(<Code onComplete={complete} />);
    fireEvent.change(box(1), { target: { value: 'x' } });
    expect(typed()).toBe('');
    for (let at = 1; at <= 6; at++) {
      expect(complete).not.toHaveBeenCalled();
      fireEvent.change(box(at), { target: { value: String(at) } });
    }
    expect(typed()).toBe('123456');
    expect(complete).toHaveBeenCalledExactlyOnceWith('123456');
  });

  it('takes a whole code that is pasted, with spaces in it, or filled in by the phone', () => {
    const { unmount } = render(<Code />);
    fireEvent.paste(box(1), { clipboardData: { getData: () => '123 456' } });
    expect(typed()).toBe('123456');
    unmount();
    render(<Code />);
    fireEvent.change(box(1), { target: { value: '654321' } });
    expect(typed()).toBe('654321');
    expect(document.activeElement).toBe(box(6));
  });

  it('goes back on Backspace in an empty box, and between boxes with the arrow keys', () => {
    render(<Code start="12" />);
    box(3).focus();
    fireEvent.keyDown(box(3), { key: 'Backspace' });
    expect(document.activeElement).toBe(box(2));
    fireEvent.keyDown(box(2), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(box(1));
    fireEvent.keyDown(box(1), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(box(1));
  });

  it('is wired to the label and the error of a FormField', () => {
    const { container } = render(
      <FormField label="Code from your app" error="That code is wrong">
        {(field) => (
          <InputOTP {...field} aria-label="Code from your app" value="" onChange={() => {}} />
        )}
      </FormField>,
    );
    expect(container.querySelector('label')?.htmlFor).toBe(box(1).id);
    expect(box(4).getAttribute('aria-invalid')).toBe('true');
    const group = screen.getByRole('group', { name: 'Code from your app' });
    const error = document.getElementById(group.getAttribute('aria-describedby') ?? '');
    expect(error?.textContent).toBe('That code is wrong');
  });
});
