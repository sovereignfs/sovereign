import { secretsOf, variablePrefix } from '@sovereignfs/manifest';
import { gte } from 'semver';
import { readManifest } from '../manifest.js';
import type { Context } from '../context.js';
import { Refused } from '../errors.js';
import { isReservedForApp, SECRET_NAME } from './names.js';
import type { Problem } from './schema.js';
import { isHosted, type HostedApp, type Lock, type Manifest, type Suite } from './types.js';

/** The manifest of a hosted app of this suite, read as the lock pins it. */
export async function manifestOf(
  ctx: Pick<Context, 'registry' | 'fetch'>,
  suite: Suite,
  lock: Lock | undefined,
  name: string,
): Promise<Manifest> {
  const app = suite.apps?.[name];
  if (!app || !isHosted(app)) {
    throw new Refused(`${name} is not a hosted app in suite.yml.`);
  }
  return readManifest(
    name,
    app,
    ctx.registry,
    suite.core.version,
    ctx.fetch,
    lock?.apps?.[name]?.digest,
  );
}

/** Whether an app asks to show its own sign-in page for core's accounts (contracts/app-manifest.md §5.5). */
export const asksDirect = (manifest: Pick<Manifest, 'signIn'>): boolean =>
  manifest.signIn?.direct === true;

/** What an app's `env` may and may not hold, given its manifest (contracts/suite.md §1.7, contracts/app-manifest.md §3). */
export function appEnvProblems(name: string, app: HostedApp, manifest: Manifest): Problem[] {
  const problems: Problem[] = [];
  const prefix = variablePrefix(manifest);
  // An app that signs nobody in through core is no client there and has no launcher entry to change (contracts/suite.md §1.7).
  if (!manifest.signIn && app.launcher !== undefined) {
    problems.push({
      at: `apps.${name}.launcher`,
      message: 'cannot be set: the app’s manifest has no signIn, so it has no launcher entry',
    });
  }
  if (app.directSignIn && !asksDirect(manifest)) {
    problems.push({
      at: `apps.${name}.directSignIn`,
      message:
        'cannot be true: the app’s manifest does not ask to show its own sign-in page (signIn.direct)',
    });
  }
  for (const variable of Object.keys(app.env ?? {})) {
    if (!variable.startsWith(`${prefix}_`)) {
      problems.push({
        at: `apps.${name}.env.${variable}`,
        message: `must begin with ${prefix}_, the prefix of the app’s manifest`,
      });
    } else if (
      isReservedForApp(
        variable,
        prefix,
        secretsOf(manifest).map((secret) => secret.name),
      )
    ) {
      problems.push({
        at: `apps.${name}.env.${variable}`,
        message: 'is given to the app by the deployment, and cannot be set here',
      });
    } else if (SECRET_NAME.test(variable)) {
      problems.push({
        at: `apps.${name}.env.${variable}`,
        message: 'looks like a secret; put it in secrets.age.yml with sv secret set',
      });
    }
  }
  return problems;
}

/**
 * The first core with direct sign-in (core-app §3.6.7). An older one refuses the option, so neither it nor the app is told: the app
 * signs people in through core's pages, as it must be able to.
 */
export const CORE_SIGNS_IN_DIRECTLY = '0.152.0';

/** Whether a hosted app shows its own sign-in page here: its manifest asks, the operator said yes, and the suite's core can. */
export const signsInDirectly = (
  suite: Pick<Suite, 'core'>,
  app: Pick<HostedApp, 'directSignIn'>,
  manifest: Pick<Manifest, 'signIn'>,
): boolean =>
  app.directSignIn === true &&
  asksDirect(manifest) &&
  gte(suite.core.version, CORE_SIGNS_IN_DIRECTLY);
