import manifest1 from '../../../contracts/schemas/app-manifest-v1.schema.json' with { type: 'json' };
import manifest2 from '../../../contracts/schemas/app-manifest-v2.schema.json' with { type: 'json' };
import manifest3 from '../../../contracts/schemas/app-manifest-v3.schema.json' with { type: 'json' };
import manifest4 from '../../../contracts/schemas/app-manifest-v4.schema.json' with { type: 'json' };
import manifest5 from '../../../contracts/schemas/app-manifest-v5.schema.json' with { type: 'json' };
import manifest6 from '../../../contracts/schemas/app-manifest-v6.schema.json' with { type: 'json' };

/** Every manifest version's JSON Schema, as published under `contracts/schemas`, by the `manifest` number. */
export const schemas = {
  1: manifest1,
  2: manifest2,
  3: manifest3,
  4: manifest4,
  5: manifest5,
  6: manifest6,
} as const;

/** The manifest versions this package reads: all that have ever been supported, since old images stay published. */
export const supportedVersions = [1, 2, 3, 4, 5, 6] as const;

export type ManifestVersion = (typeof supportedVersions)[number];

/** The version a document says it is, when it says one this package reads. */
export function versionOf(document: unknown): ManifestVersion | undefined {
  const version = (document as { manifest?: unknown } | null)?.manifest;
  return (supportedVersions as readonly unknown[]).includes(version)
    ? (version as ManifestVersion)
    : undefined;
}
