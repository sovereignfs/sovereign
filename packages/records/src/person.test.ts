import { describe, expect, it, vi } from 'vitest';
import { newId } from './ids.js';
import { newKeyring, writtenKeys } from './keyring.js';
import {
  bindReceive,
  isBoundReceive,
  giverOf,
  handKeyring,
  makePersonKeys,
  nextEpoch,
  openHanded,
  unlockPersonKeys,
} from './person.js';
import { DoesNotOpen } from './seal.js';
import { HANDED_KEYRING, isKeyringText, PERSON_KEYS } from './shape.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

const appKey = () =>
  crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const person = async (name: string, app = 'tally') => {
  const key = await appKey();
  const { keys, locked } = await makePersonKeys(key, { app, person: name });
  return { name, key, keys, locked };
};

describe('a person’s key pairs', () => {
  it('are locked with the app key, and open only for that person and app', async () => {
    const sama = await person('sama');
    expect(sama.locked).toMatch(PERSON_KEYS);
    const again = await unlockPersonKeys(sama.key, sama.locked, { app: 'tally', person: 'sama' });
    expect(again.public).toEqual(sama.keys.public);
    for (const holder of [
      { app: 'tally', person: 'amara' },
      { app: 'ledger', person: 'sama' },
    ])
      await expect(unlockPersonKeys(sama.key, sama.locked, holder)).rejects.toThrow(DoesNotOpen);
    await expect(
      unlockPersonKeys(await appKey(), sama.locked, { app: 'tally', person: 'sama' }),
    ).rejects.toThrow(DoesNotOpen);
  });

  it('cannot be read out by a script', async () => {
    const { keys } = await person('sama');
    expect([keys.sign.extractable, keys.receive.extractable]).toEqual([false, false]);
  });
});

describe('a keyring handed to another member', () => {
  const book = newId();
  const hand = async (keyring = newKeyring()) => {
    const [sama, amara] = await Promise.all([person('sama'), person('amara')]);
    const handed = await handKeyring({
      app: 'tally',
      book,
      keyring,
      from: { person: 'sama', sign: sama.keys.sign },
      to: { person: 'amara', receive: amara.keys.public.receive },
      about: { anchor: 'sama' },
    });
    return { sama, amara, handed, keyring };
  };

  it('opens for the one it is for, with the giver’s key, and says who gave it', async () => {
    const { sama, amara, handed, keyring } = await hand(nextEpoch(newKeyring()));
    expect(handed).toMatch(HANDED_KEYRING);
    expect(isKeyringText(handed)).toBe(true);
    expect(giverOf(handed)).toBe('sama');
    const opened = await openHanded({
      app: 'tally',
      book,
      handed,
      me: { person: 'amara', keys: amara.keys },
      giverKeys: [sama.keys.public.sign],
    });
    expect(opened.from).toBe('sama');
    expect(opened.about).toEqual({ anchor: 'sama' });
    expect(writtenKeys(opened.keyring)).toEqual(writtenKeys(keyring));
  });

  it('opens for nobody else, in no other book or app, and not with somebody else’s signature', async () => {
    const { sama, amara, handed } = await hand();
    const nico = await person('nico');
    const tries = [
      {
        app: 'tally',
        book,
        me: { person: 'nico', keys: nico.keys },
        giverKeys: [sama.keys.public.sign],
      },
      {
        app: 'tally',
        book,
        me: { person: 'nico', keys: amara.keys },
        giverKeys: [sama.keys.public.sign],
      },
      {
        app: 'tally',
        book: newId(),
        me: { person: 'amara', keys: amara.keys },
        giverKeys: [sama.keys.public.sign],
      },
      {
        app: 'shopper',
        book,
        me: { person: 'amara', keys: amara.keys },
        giverKeys: [sama.keys.public.sign],
      },
      {
        app: 'tally',
        book,
        me: { person: 'amara', keys: amara.keys },
        giverKeys: [nico.keys.public.sign],
      },
      { app: 'tally', book, me: { person: 'amara', keys: amara.keys }, giverKeys: [] },
    ];
    for (const each of tries)
      await expect(openHanded({ ...each, handed })).rejects.toThrow(DoesNotOpen);
  });

  it('does not open when any part of it was changed, or another giver is named', async () => {
    const { sama, amara, handed } = await hand();
    const parts = handed.split('.');
    const changed = parts.map((part, i) => {
      if (i === 0) return undefined;
      const copy = [...parts];
      const last = part.at(-2) === 'A' ? 'B' : 'A';
      copy[i] = part.slice(0, -2) + last + part.slice(-1);
      return copy.join('.');
    });
    const named = [...parts];
    named[1] = Buffer.from('nico').toString('base64url');
    for (const each of [...changed.filter((c): c is string => c !== undefined), named.join('.')])
      await expect(
        openHanded({
          app: 'tally',
          book,
          handed: each,
          me: { person: 'amara', keys: amara.keys },
          giverKeys: [sama.keys.public.sign],
        }),
      ).rejects.toThrow(DoesNotOpen);
  });
});

describe('the next epoch', () => {
  it('adds a new key, and keeps every one before', () => {
    const first = newKeyring();
    const next = nextEpoch(nextEpoch(first));
    expect([...next.keys()]).toEqual([1, 2, 3]);
    expect(next.get(1)).toEqual(first.get(1));
    expect(next.get(3)).not.toEqual(next.get(2));
  });
});

describe('a receiving key, signed', () => {
  it('is good for that member, book and app, with their signing key only', async () => {
    const [sama, amara] = await Promise.all([person('sama'), person('amara')]);
    const book = newId();
    const member = newId();
    const place = { app: 'tally', book, member, receive: sama.keys.public.receive };
    const sig = await bindReceive(sama.keys.sign, place);
    expect(
      await isBoundReceive([amara.keys.public.sign, sama.keys.public.sign], { ...place, sig }),
    ).toBe(true);
    for (const wrong of [
      { ...place, book: newId() },
      { ...place, member: newId() },
      { ...place, app: 'shopper' },
      { ...place, receive: amara.keys.public.receive },
    ])
      expect(await isBoundReceive([sama.keys.public.sign], { ...wrong, sig })).toBe(false);
    expect(await isBoundReceive([amara.keys.public.sign], { ...place, sig })).toBe(false);
  });
});
