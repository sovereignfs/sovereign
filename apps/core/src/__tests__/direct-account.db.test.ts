import { createTestDatabase, testDialect } from '@sovereignfs/database/testing';
import { describe } from 'vitest';
import { directAccountSuite } from './direct-account.suite';

describe(`core's direct account forms on ${testDialect}`, () => {
  directAccountSuite(() => createTestDatabase());
});
