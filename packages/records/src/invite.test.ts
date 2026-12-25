import { describe, expect, it, vi } from 'vitest';
import { newId } from './ids.js';
import { newKeyring, writtenKeys } from './keyring.js';
import { doorOf, makeInvitation, openInvitation, proofOf } from './invite.js';
import { nextEpoch } from './person.js';
import { DoesNotOpen } from './seal.js';
import { hashOf, INVITATION } from './shape.js';

// Sealing and signing many records takes longer than the usual five seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

describe('an invitation by link', () => {
  const book = newId();
  const keyring = nextEpoch(newKeyring());
  const about = { group: 'Lisbon', by: 'Sama' };
  const make = () => makeInvitation({ app: 'tally', book, keyring, about });

  it('gives the book, every epoch and what the app put in, to whoever has the secret', async () => {
    const made = await make();
    expect(made.sealed).toMatch(INVITATION);
    const opened = await openInvitation({ app: 'tally', ...made });
    expect(opened.book).toBe(book);
    expect(writtenKeys(opened.keyring)).toEqual(writtenKeys(keyring));
    expect(opened.about).toEqual(about);
  });

  it('opens with no other secret, id or app, and not when changed', async () => {
    const [made, other] = [await make(), await make()];
    const sealed =
      made.sealed.slice(0, -2) + (made.sealed.at(-2) === 'A' ? 'B' : 'A') + made.sealed.at(-1);
    for (const each of [
      { app: 'tally', ...made, secret: other.secret },
      { app: 'tally', ...made, id: other.id },
      { app: 'shopper', ...made },
      { app: 'tally', ...made, sealed },
      { app: 'tally', ...made, secret: 'short' },
    ])
      await expect(openInvitation(each)).rejects.toThrow(DoesNotOpen);
  });

  it('has a door for the server and a proof for the book, which are not alike and not the secret', async () => {
    const made = await make();
    const door = await doorOf('tally', made.id, made.secret);
    const proof = await proofOf('tally', made.id, made.secret);
    expect(await hashOf(door)).toBe(made.doorHash);
    expect(proof).toBe(made.proof);
    expect(new Set([door, proof, made.secret, made.doorHash]).size).toBe(4);
    const other = await make();
    expect(await proofOf('tally', other.id, made.secret)).not.toBe(proof);
    expect(await proofOf('shopper', made.id, made.secret)).not.toBe(proof);
  });
});
