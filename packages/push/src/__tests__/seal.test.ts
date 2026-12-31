import { describe, expect, it } from 'vitest';
import { sealWith } from '../seal';

const ABOUT = 'sama https://fcm.googleapis.com/fcm/send/1';
const TEXT = '{"p256dh":"p","auth":"a"}';

describe('sealWith', () => {
  it('opens what was sealed before, whatever version sealed it', () => {
    // Made by the first app that had this, before it was here. If this fails, the code is wrong and not the text.
    const kept = 'dKYT0nxsTFV2FzDwL-1uzPEnjKNCErxX9vXrxFf9Ltmrx0_Wwu3Ns3zMUonO9UU3IXndLhg';
    expect(sealWith('a secret of the app').open(kept, ABOUT)).toBe(TEXT);
  });

  it('opens nothing with another secret or purpose, or about something else', () => {
    const sealed = sealWith('one').seal(TEXT, ABOUT);
    expect(sealWith('one').open(sealed, ABOUT)).toBe(TEXT);
    expect(sealWith('two').open(sealed, ABOUT)).toBeUndefined();
    expect(sealWith('one', 'something else').open(sealed, ABOUT)).toBeUndefined();
    expect(
      sealWith('one').open(sealed, 'amara https://fcm.googleapis.com/fcm/send/1'),
    ).toBeUndefined();
  });

  it('opens nothing that was changed or cut short, and never throws', () => {
    const seal = sealWith('one');
    const bytes = Buffer.from(seal.seal(TEXT, ABOUT), 'base64url');
    for (let at = 0; at < bytes.length; at += 1) {
      const changed = Buffer.from(bytes);
      changed[at] = (changed[at] ?? 0) ^ 1;
      expect(seal.open(changed.toString('base64url'), ABOUT)).toBeUndefined();
      expect(seal.open(bytes.subarray(0, at).toString('base64url'), ABOUT)).toBeUndefined();
    }
  });

  it('seals the same text differently each time, and needs a secret', () => {
    expect(sealWith('one').seal(TEXT, ABOUT)).not.toBe(sealWith('one').seal(TEXT, ABOUT));
    expect(() => sealWith('')).toThrow(TypeError);
  });
});
