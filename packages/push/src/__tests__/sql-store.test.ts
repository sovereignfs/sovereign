import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { connect } from '@sovereignfs/database';
import { sqlPushStoreSuite } from './sql-store.suite.js';

// On a SQLite file that is thrown away, so `pnpm test` runs it with no database service.
sqlPushStoreSuite(async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'push-test-'));
  const file = path.join(folder, 'test.db');
  const database = await connect({ dialect: 'sqlite', url: `file:${file}`, path: file });
  return {
    database,
    close: async () => {
      await database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
});
