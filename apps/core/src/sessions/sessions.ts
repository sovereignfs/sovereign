import type { Database } from '@sovereignfs/database';
import { listSessions as listAll, type SessionSummary } from '@sovereignfs/auth/server';
import { NAMES } from '../oauth/schema-names';

/** How a session's device and address are told apart is the sign-in package's (auth.md §6). */
export { describeAddress, describeDevice } from '@sovereignfs/auth/server';
/** A person's own sessions are ended by the sign-in package (auth.md §4, rule 13). */
export { endOtherSessions, endSession, type SessionSummary } from '@sovereignfs/auth/server';

/**
 * A person's own sessions (auth.md §4, rule 13), where one an app opened from its own page says so and which app (core-app §3.6.7): the
 * device and the address beside it are that app's word.
 */
export async function listSessions(
  database: Database,
  userId: string,
  currentSessionId: string,
  now: number = Date.now(),
): Promise<SessionSummary[]> {
  const [sessions, direct] = await Promise.all([
    listAll(database, userId, currentSessionId, now),
    database.run(
      `select d.session_id, o.name from direct_sessions d
         join sessions s on s.id = d.session_id
         left join ${NAMES.clients} o on o.${NAMES.client.clientId} = d.client_id
        where s.user_id = ?`,
      [userId],
    ),
  ]);
  const apps = new Map(
    direct.rows.map((row) => [String(row.session_id), row.name ? String(row.name) : 'An app']),
  );
  return sessions.map((session) => {
    const app = apps.get(session.id);
    return app === undefined
      ? session
      : { ...session, device: `${app}, direct sign-in (${session.device})` };
  });
}
