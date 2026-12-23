import { createTestDatabase, testDialect } from '@sovereignfs/database/testing';
import { describe } from 'vitest';
import { directSignInSuite } from './direct-sign-in.suite';

describe(`core's direct sign-in on ${testDialect}`, () => {
  directSignInSuite(() => createTestDatabase());
});
