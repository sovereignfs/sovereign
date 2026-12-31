import { createTestDatabase } from '@sovereignfs/database/testing';
import { sqlPushStoreSuite } from './sql-store.suite.js';

// On the dialect SV_DB_DIALECT names: sqld, a SQLite file or PostgreSQL.
sqlPushStoreSuite(async () => {
  const target = await createTestDatabase();
  const database = await target.open();
  return {
    database,
    close: async () => {
      await database.close();
      await target.cleanup();
    },
  };
});
