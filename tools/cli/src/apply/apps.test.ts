import { describe, expect, it } from 'vitest';
import { manifestOf } from '../testing/world.js';
import type { ExternalApp, HostedApp, Manifest, Suite } from '../suite/types.js';
import { CORE_SIGNS_IN_DIRECTLY } from '../suite/apps.js';
import { appEnvironment } from './render.js';
import { CORE_KEEPS_SESSION, databaseOf, externalClient, hostedClient } from './apps.js';

const suite: Suite = {
  schema: 1,
  domain: 'sovereign.local',
  core: { version: '0.71.0' },
  database: { version: '18' },
  server: { host: 'h' },
  secrets: { recipients: ['age1abc'] },
};
const manifest = (extra: Record<string, unknown> = {}) => manifestOf(extra) as unknown as Manifest;
const flags = (args: string[]) => {
  const out: Record<string, string[]> = {};
  let current = '';
  for (const word of args) {
    if (word.startsWith('--')) out[(current = word)] = [];
    else out[current]?.push(word);
  }
  return out;
};

describe('what a hosted app is registered as', () => {
  const app: HostedApp = { image: 'ghcr.io/e/notes:1' };

  it('comes from its manifest and its name: addresses on its subdomain, the scopes it asks for, and trusted', () => {
    const args = flags(hostedClient(suite, 'notes', app, manifest()));
    expect(args['--name']).toEqual(['Notes']);
    expect(args['--redirect']).toEqual([
      'https://notes.sovereign.local/api/auth/callback/sovereign',
    ]);
    expect(args['--post-logout']).toEqual(['https://notes.sovereign.local/']);
    expect(args['--back-channel']).toEqual([
      'https://notes.sovereign.local/api/auth/back-channel-logout',
    ]);
    expect(args['--scope']).toEqual(['openid', 'profile', 'email']);
    expect(args['--trusted']).toEqual([]);
    expect(args['--launch-url']).toEqual(['https://notes.sovereign.local/']);
    expect(args['--public']).toBeUndefined();
  });

  it('asks to be told of an account deleted at the address its manifest names', () => {
    const args = flags(
      hostedClient(
        suite,
        'notes',
        app,
        manifest({ signIn: { redirect: ['/cb'], accountDeleted: '/gone', scopes: ['openid'] } }),
      ),
    );
    expect(args['--account-deleted']).toEqual(['https://notes.sovereign.local/gone']);
  });

  it('is allowed its own sign-in page only when it asks, the operator said yes and the core can', () => {
    const asks = manifest({
      manifest: 6,
      signIn: { redirect: ['/cb'], scopes: ['openid'], direct: true, directReturn: '/link' },
    });
    const yes = { ...app, directSignIn: true };
    const at = (version: string) => ({ ...suite, core: { version } });
    const told = (version: string, one: HostedApp, its: Manifest) => {
      const world = { ...at(version), apps: { notes: one } };
      const registered = '--direct-sign-in' in flags(hostedClient(world, 'notes', one, its));
      const env = appEnvironment({
        name: 'notes',
        suite: world,
        image: 'i',
        manifest: its,
        clientId: 'c',
        stateDir: '/s',
        secrets: {},
        internalCa: false,
      });
      expect(env.NOTES_CORE_DIRECT).toBe(registered ? 'true' : undefined);
      expect(flags(hostedClient(world, 'notes', one, its))['--direct-return']).toEqual(
        registered ? ['https://notes.sovereign.local/link'] : undefined,
      );
      return registered;
    };
    expect(told(CORE_SIGNS_IN_DIRECTLY, yes, asks)).toBe(true);
    expect(told(CORE_SIGNS_IN_DIRECTLY, app, asks)).toBe(false);
    expect(told(CORE_SIGNS_IN_DIRECTLY, yes, manifest())).toBe(false);
    expect(told('0.151.1', yes, asks)).toBe(false);
  });

  it('gives core the key return address a manifest 4 names, and none without one', () => {
    const encrypted = flags(
      hostedClient(
        suite,
        'notes',
        app,
        manifest({ manifest: 4, encryption: { return: '/auth/keys' } }),
      ),
    );
    expect(encrypted['--key-return']).toEqual(['https://notes.sovereign.local/auth/keys']);
    expect(flags(hostedClient(suite, 'notes', app, manifest()))['--key-return']).toBeUndefined();
  });

  it('has the launcher the manifest gives, changed by what the operator wrote and nothing else', () => {
    const plain = flags(
      hostedClient(
        suite,
        'notes',
        app,
        manifest({ description: 'Notes for us', icon: '/icon.png', launch: '/home' }),
      ),
    );
    expect(plain['--description']).toEqual(['Notes for us']);
    expect(plain['--icon']).toEqual(['https://notes.sovereign.local/icon.png']);
    expect(plain['--launch-url']).toEqual(['https://notes.sovereign.local/home']);
    const changed = flags(
      hostedClient(
        suite,
        'notes',
        {
          ...app,
          launcher: {
            description: 'Ours',
            launchUrl: 'https://notes.sovereign.local/start',
            show: false,
          },
        },
        manifest(),
      ),
    );
    expect(changed['--description']).toEqual(['Ours']);
    expect(changed['--launch-url']).toEqual(['https://notes.sovereign.local/start']);
    expect(changed['--hide']).toEqual([]);
  });

  it('is not changed by anything the operator writes about trust or scopes, which are not theirs to give a hosted app', () => {
    const args = hostedClient(
      suite,
      'notes',
      { ...app, trusted: true, scopes: ['roles'] } as HostedApp,
      manifest(),
    );
    expect(args).not.toContain('roles');
  });
});

describe('what an external app is registered as', () => {
  const app: ExternalApp = {
    external: true,
    name: 'Team wiki',
    redirect: ['https://wiki.sovereign.local/cb'],
  };

  it('is only what the operator wrote, untrusted unless they said, and confidential unless they said', () => {
    const args = flags(externalClient(app));
    expect(args['--name']).toEqual(['Team wiki']);
    expect(args['--redirect']).toEqual(['https://wiki.sovereign.local/cb']);
    expect(args['--trusted']).toBeUndefined();
    expect(args['--public']).toBeUndefined();
    expect(args['--scope']).toBeUndefined();
    const full = flags(
      externalClient({
        ...app,
        postLogout: ['https://wiki.sovereign.local/bye'],
        backChannel: 'https://wiki.sovereign.local/out',
        scopes: ['openid', 'roles'],
        type: 'public',
        trusted: true,
      }),
    );
    expect(full['--public']).toEqual([]);
    expect(full['--trusted']).toEqual([]);
    expect(full['--scope']).toEqual(['openid', 'roles']);
    expect(full['--back-channel']).toEqual(['https://wiki.sovereign.local/out']);
    expect(full['--account-deleted']).toBeUndefined();
    expect(full['--key-return']).toBeUndefined();
  });

  it('leaves the person’s core session when signing out of it, on a core that knows how, and asks nothing of an older one', () => {
    expect(flags(externalClient(app, CORE_KEEPS_SESSION))['--keep-core-session']).toEqual([]);
    expect(flags(externalClient(app, '1.2.0'))['--keep-core-session']).toEqual([]);
    expect(flags(externalClient(app, '0.118.0'))['--keep-core-session']).toBeUndefined();
    expect(flags(externalClient(app))['--keep-core-session']).toBeUndefined();
  });

  it('passes on where core tells it of a deleted account and returns its key, when the operator gave them', () => {
    const args = flags(
      externalClient({
        ...app,
        accountDeleted: 'https://wiki.sovereign.local/gone',
        keyReturn: 'https://wiki.sovereign.local/key',
      }),
    );
    expect(args['--account-deleted']).toEqual(['https://wiki.sovereign.local/gone']);
    expect(args['--key-return']).toEqual(['https://wiki.sovereign.local/key']);
  });
});

describe('an app’s database', () => {
  it('is named for the app, with a hyphen made an underscore, and is also the role that owns it', () => {
    expect(databaseOf('notes')).toBe('app_notes');
    expect(databaseOf('team-wiki')).toBe('app_team_wiki');
    expect(databaseOf('a'.repeat(32)).length).toBeLessThan(63);
  });
});
