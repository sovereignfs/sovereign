import { lstatSync } from 'node:fs';
import path from 'node:path';
import type { SecretsDocument } from '../secrets/store.js';
import { MAIL_UI_PORT, usesMailpit } from './environment.js';
import type { Problem } from './schema.js';
import { isContainer, isHosted, type ContainerApp, type Suite } from './types.js';

/**
 * Container apps (operator-cli §6.4.7, contracts/suite.md §1.7): what `suite.yml` says of one, and the rules of it a schema cannot say.
 */

/** The container apps of a suite, in its order. */
export const containerApps = (suite: Suite): [string, ContainerApp][] =>
  Object.entries(suite.apps ?? {}).flatMap(([name, app]) =>
    isContainer(app) ? [[name, app] as [string, ContainerApp]] : [],
  );

/** The public name a container app answers at. */
export const containerHost = (suite: Suite, name: string, app: ContainerApp): string =>
  app.host ?? `${name}.${suite.domain}`;

/** Whether any service asks for the database, which the app then has one of. */
export const usesDatabase = (app: ContainerApp): boolean =>
  Object.values(app.services).some((service) => service.database !== undefined);

/** The names whose values `secrets.age.yml` holds for the app: those its services list, each once. */
export const secretNamesOf = (app: ContainerApp): string[] => [
  ...new Set(Object.values(app.services).flatMap((service) => service.secrets ?? [])),
];

/** A route's `to`, which the schema has already held to `service:port`. */
export function targetOf(to: string): { service: string; port: number } {
  const at = to.lastIndexOf(':');
  return { service: to.slice(0, at), port: Number(to.slice(at + 1)) };
}

export type Published = { server: number; container: number; protocol: 'tcp' | 'udp' };

/** A `publish` entry, `7400/udp` or `8443:443/tcp`, which the schema has already held to that shape. */
export function parsePublish(value: string): Published {
  const [ports = '', protocol] = value.split('/');
  const [server, container] = ports.split(':');
  return {
    server: Number(server),
    container: Number(container ?? server),
    protocol: protocol === 'udp' ? 'udp' : 'tcp',
  };
}

/** What every port a container app publishes is, and which service publishes it. */
export const publishedPorts = (suite: Suite) =>
  containerApps(suite).flatMap(([app, definition]) =>
    Object.entries(definition.services).flatMap(([service, { publish }]) =>
      (publish ?? []).map((written) => ({ app, service, written, ...parsePublish(written) })),
    ),
  );

/** The longest name Docker's resolver can be asked for, which the proxy asks it for each service by. */
const MAX_LABEL = 63;

const isPort = (port: number) => port >= 1 && port <= 65535;

/** Whether a value looks like a secret is judged by `rules.ts`, which gives it: the two would otherwise import each other. */
export function containerProblems(
  suite: Suite,
  looksLikeSecret: (value: string) => boolean,
): Problem[] {
  const problems: Problem[] = [];
  const add = (at: string, message: string) => problems.push({ at, message });

  // One container, one name: a hosted app's is its own, and a service's joins its app's and its own.
  const containers = new Map<string, string>();
  for (const [name, app] of Object.entries(suite.apps ?? {})) {
    if (isHosted(app)) containers.set(`sv-app-${name}`, name);
  }
  for (const [name, app] of containerApps(suite)) {
    for (const service of Object.keys(app.services)) {
      const container = `sv-app-${name}-${service}`;
      const other = containers.get(container);
      const at = `apps.${name}.services.${service}`;
      if (other !== undefined)
        add(at, `would run in a container called ${container}, as ${other} does; rename one`);
      containers.set(container, `${name}’s ${service}`);
      if (container.length > MAX_LABEL) {
        add(
          at,
          `would run in a container called ${container}, which is longer than the ${MAX_LABEL} characters a name can be asked for by; shorten the app’s or the service’s name`,
        );
      }
    }
  }

  // The ports of the server that are in use already, by what each is written as.
  const taken = new Map<string, string>();
  taken.set(`${suite.server.port ?? 22}/tcp`, 'SSH uses (server.port)');
  if (usesMailpit(suite))
    taken.set(`${MAIL_UI_PORT}/tcp`, 'Mailpit’s inbox is on, on this instance');

  for (const [name, app] of containerApps(suite)) {
    const services = Object.entries(app.services);
    if (app.routes === undefined) {
      if (services.length > 1) {
        add(`apps.${name}.routes`, 'are needed to say which requests go to which of its services');
      } else if (services[0] && services[0][1].port === undefined) {
        add(
          `apps.${name}.services.${services[0][0]}.port`,
          'is needed, since the app has no routes: it is where every request goes',
        );
      }
    } else {
      for (const [service, definition] of services) {
        if (definition.port !== undefined)
          add(
            `apps.${name}.services.${service}.port`,
            'cannot be set in an app with routes, which say where requests go',
          );
      }
      app.routes.forEach((route, index) => {
        const at = `apps.${name}.routes.${index}`;
        if (!route.path && !route.header && index !== (app.routes?.length ?? 0) - 1)
          add(at, 'takes every request, so no route after it would be reached: put it last');
        const { service, port } = targetOf(route.to);
        if (!Object.hasOwn(app.services, service))
          add(`${at}.to`, `names ${service}, which is not a service of ${name}`);
        if (!isPort(port)) add(`${at}.to`, `${port} is not a port: 1 to 65535`);
      });
    }

    for (const [service, definition] of services) {
      const at = `apps.${name}.services.${service}`;
      // A variable is given once, from one place.
      const given = new Map<string, string>();
      for (const [from, variables] of [
        ['env', Object.keys(definition.env ?? {})],
        ['secrets', definition.secrets ?? []],
        ['database', Object.values(definition.database ?? {})],
      ] as const) {
        for (const variable of variables) {
          const before = given.get(variable);
          if (before !== undefined)
            add(
              `${at}.${from}`,
              `${variable} is also given by ${before}; a variable is given in one place`,
            );
          given.set(variable, from);
        }
      }
      for (const [variable, value] of Object.entries(definition.env ?? {})) {
        if (looksLikeSecret(value))
          add(
            `${at}.env.${variable}`,
            `looks like a secret; list it under secrets and set it with sv secret set ${variable} --app ${name}`,
          );
      }
      for (const written of definition.publish ?? []) {
        const { server, container, protocol } = parsePublish(written);
        const where = `${at}.publish`;
        if (!isPort(server) || !isPort(container)) {
          add(where, `${written} is not of ports from 1 to 65535`);
          continue;
        }
        if (server === 80 || server === 443) {
          add(where, `${written} takes port ${server}, which only the proxy publishes`);
          continue;
        }
        const key = `${server}/${protocol}`;
        const other = taken.get(key);
        if (other !== undefined) add(where, `${written} takes port ${key}, which ${other}`);
        else taken.set(key, `${name}’s ${service} publishes`);
      }
    }
  }
  return problems;
}

/** Whether a path under `root` is a regular file reached through no link. */
function isPlainFile(root: string, relative: string): boolean {
  let at = root;
  const parts = relative.split('/');
  for (const [index, part] of parts.entries()) {
    at = path.join(at, part);
    let stats;
    try {
      stats = lstatSync(at);
    } catch {
      return false;
    }
    if (index === parts.length - 1) return stats.isFile();
    if (!stats.isDirectory()) return false;
  }
  return false;
}

/**
 * What a container app needs of the files around `suite.yml` (operator-cli §4.5, §6.5): every file it mounts is there, and
 * `secrets.age.yml` holds a value for each name a service lists and for no other. `sv push` asks it of the repository, and `sv apply` of
 * the commit it was sent.
 */
export function containerRepositoryProblems(
  root: string,
  suite: Suite,
  secrets: SecretsDocument,
): Problem[] {
  const problems: Problem[] = [];
  const add = (at: string, message: string) => problems.push({ at, message });
  for (const [name, app] of containerApps(suite)) {
    const listed = secretNamesOf(app);
    const held = Object.keys(secrets[name] ?? {});
    for (const variable of listed) {
      if (!held.includes(variable))
        add(
          `apps.${name}`,
          `lists the secret ${variable}, which has no value; set it with sv secret set ${variable} --app ${name}`,
        );
    }
    for (const variable of held) {
      if (!listed.includes(variable))
        add(
          `secrets.age.yml.${name}.${variable}`,
          `is not listed under secrets by any service of ${name}; remove it with sv secret remove ${variable} --app ${name}`,
        );
    }
    for (const [service, definition] of Object.entries(app.services)) {
      for (const source of Object.values(definition.files ?? {})) {
        if (!isPlainFile(root, `files/${name}/${source}`))
          add(
            `apps.${name}.services.${service}.files`,
            `files/${name}/${source} is not a file that is there; add it and commit it`,
          );
      }
    }
  }
  return problems;
}
