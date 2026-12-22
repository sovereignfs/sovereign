'use client';

import { useId } from 'react';
import { InputOTP } from '../InputOTP/InputOTP';
import styles from './Auth.module.css';

export interface AuthCodeInputProps {
  /** What the group is called for a screen reader, and shown above the boxes. */
  label: string;
  /** The digits typed so far, at most `length` of them. */
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
}

/** The code of the second step: an `InputOTP` as wide as the form, with its label above it. */
export function AuthCodeInput({
  label,
  value,
  onChange,
  length,
  disabled,
  invalid,
}: AuthCodeInputProps) {
  const labelId = `${useId()}-label`;
  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <p id={labelId} className={styles.label}>
          {label}
        </p>
      </div>
      <InputOTP
        size="lg"
        value={value}
        onChange={onChange}
        length={length}
        disabled={disabled}
        aria-labelledby={labelId}
        aria-invalid={invalid || undefined}
      />
    </div>
  );
}
