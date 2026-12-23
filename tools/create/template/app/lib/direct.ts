import type { DirectAccountOptions } from '@sovereignfs/auth/client';
import { sovereign } from './sovereign';

/** What this app's own pages for the instance's accounts say and ask (auth.md §8.3), or nothing while core cannot be reached. */
export async function directOptions(): Promise<
  { instance: string; options: DirectAccountOptions } | undefined
> {
  try {
    const sv = sovereign();
    const [branding, options] = await Promise.all([
      sv.instance.getBranding(),
      sv.auth.directOptions(),
    ]);
    return { instance: branding.name, options: options as DirectAccountOptions };
  } catch {
    return undefined;
  }
}
