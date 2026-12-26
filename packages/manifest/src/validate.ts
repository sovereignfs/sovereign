import Ajv2020 from 'ajv/dist/2020';
import { schemas, supportedVersions, versionOf, type ManifestVersion } from './schemas';
import { secretsOf, variablePrefix } from './normalise';
import type { Manifest, Problem } from './types';

const ajv = new Ajv2020({ strict: false, allErrors: true });
const validators = {
  1: ajv.compile(schemas[1]),
  2: ajv.compile(schemas[2]),
  3: ajv.compile(schemas[3]),
  4: ajv.compile(schemas[4]),
  5: ajv.compile(schemas[5]),
  6: ajv.compile(schemas[6]),
} satisfies Record<ManifestVersion, unknown>;

export type Validated = { ok: true; manifest: Manifest } | { ok: false; problems: Problem[] };

/**
 * Whether a document is a manifest, by the schema of the version it says it is and by the rules a schema cannot say
 * (`contracts/app-manifest.md`): every problem, each once, none naming a value that is not the author's own. A document that says no
 * version, or one this package does not read, is held to the newest schema it does, which names the `manifest` field as the problem.
 */
export function validate(document: unknown): Validated {
  const version = versionOf(document) ?? newest();
  const validator = validators[version];
  const problems = validator(document) ? [] : schemaProblems(validator.errors ?? []);
  if (problems.length === 0) problems.push(...ruleProblems(document as Manifest));
  return problems.length === 0
    ? { ok: true, manifest: document as Manifest }
    : { ok: false, problems };
}

function newest(): ManifestVersion {
  return supportedVersions[supportedVersions.length - 1] as ManifestVersion;
}

type SchemaError = {
  keyword: string;
  instancePath: string;
  message?: string;
  params: Record<string, unknown>;
};

function schemaProblems(errors: readonly SchemaError[]): Problem[] {
  const seen = new Set<string>();
  const problems: Problem[] = [];
  for (const error of errors) {
    // `if`/`then`/`oneOf` branches add errors that only repeat the real one.
    if (error.keyword === 'if' || error.keyword === 'oneOf') continue;
    const at =
      error.instancePath === '' ? '(top level)' : error.instancePath.slice(1).replace(/\//g, '.');
    const extra =
      error.keyword === 'additionalProperties'
        ? ` (${String(error.params.additionalProperty)} is not allowed)`
        : error.keyword === 'propertyNames'
          ? ` (${String(error.params.propertyName)})`
          : '';
    // The one `not` in the prefix is core’s own, and saying so is kinder than "must NOT be valid".
    const message =
      error.keyword === 'not' && at === 'prefix'
        ? 'is core’s own prefix and cannot be used by an app'
        : error.keyword === 'uniqueItems'
          ? `has the same item twice (at ${Math.min(Number(error.params.i), Number(error.params.j))} and ${Math.max(Number(error.params.i), Number(error.params.j))}, counting from 0)`
          : `${error.message ?? 'is not valid'}${extra}`;
    const key = `${at}|${message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    problems.push({ at, message });
  }
  return problems;
}

/**
 * What a schema cannot say (§2.5): each name a secret is made for begins with the app’s variable prefix, and none is named twice (in
 * manifest 2 an entry may be a name or an object, which `uniqueItems` cannot compare by name).
 */
function ruleProblems(manifest: Manifest): Problem[] {
  const prefix = variablePrefix(manifest);
  const problems: Problem[] = [];
  const seen = new Set<string>();
  secretsOf(manifest).forEach(({ name }, index) => {
    if (!name.startsWith(`${prefix}_`)) {
      problems.push({
        at: `generate.${index}`,
        message: `must begin with ${prefix}_, the app’s prefix`,
      });
    }
    if (seen.has(name)) problems.push({ at: `generate.${index}`, message: 'is named twice' });
    seen.add(name);
    if (
      manifest.manifest >= 3 &&
      'storage' in manifest &&
      manifest.storage === true &&
      name === `${prefix}_STORAGE_SIGNING_KEY`
    ) {
      problems.push({
        at: `generate.${index}`,
        message: 'is made by the instance for an app with storage, so it is not generated here',
      });
    }
  });
  // The instance mounts the app's folder of files at /data/s3/<app>; a data path there would hide it or be hidden by it. A path above it,
  // such as /data, is fine: Docker mounts the folder inside it.
  if (manifest.manifest >= 3 && 'storage' in manifest && manifest.storage === true) {
    (manifest.data ?? []).forEach((target, index) => {
      if (target === '/data/s3' || target.startsWith('/data/s3/')) {
        problems.push({
          at: `data.${index}`,
          message:
            'must not be /data/s3 or inside it, where the instance mounts the app’s files (storage)',
        });
      }
    });
  }
  return problems;
}
