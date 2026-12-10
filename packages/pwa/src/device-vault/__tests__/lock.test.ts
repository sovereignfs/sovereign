import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../storage';
import { deviceVault } from '../vault';
import { PASSPHRASE, fakePage } from './helpers';

const IDLE = 5 * 60_000;
const BACKGROUND = 30_000;

async function open() {
  const page = fakePage();
  const vault = deviceVault({
    appId: 'notes',
    appName: 'Notes',
    storage: memoryStorage(),
    environment: page.environment,
    now: page.now,
  });
  await vault.create({ passphrase: PASSPHRASE });
  return { vault, page };
}

describe('the idle lock', () => {
  it('locks after five minutes with no use, and not before', async () => {
    const { vault, page } = await open();
    page.advance(IDLE - 1);
    expect(vault.isUnlocked()).toBe(true);
    page.advance(1);
    expect(vault.isUnlocked()).toBe(false);
  });

  it('starts again with each use of the vault', async () => {
    const { vault, page } = await open();
    page.advance(IDLE - 1000);
    await vault.put('k', 'v');
    page.advance(IDLE - 1000);
    expect(vault.isUnlocked()).toBe(true);
    await vault.get('k');
    page.advance(IDLE - 1000);
    expect(vault.isUnlocked()).toBe(true);
    page.advance(1000);
    expect(vault.isUnlocked()).toBe(false);
  });

  it('follows the time set for it, which takes effect at once', async () => {
    const { vault, page } = await open();
    await vault.updateSettings({ idleLockMs: 10_000 });
    page.advance(9_999);
    expect(vault.isUnlocked()).toBe(true);
    page.advance(1);
    expect(vault.isUnlocked()).toBe(false);
  });

  it('refuses a time too short to use, or not a whole number', async () => {
    const { vault } = await open();
    await expect(vault.updateSettings({ idleLockMs: 10 })).rejects.toThrow(TypeError);
    await expect(vault.updateSettings({ backgroundLockMs: 1.5 })).rejects.toThrow(TypeError);
    expect(await vault.settings()).toEqual({ idleLockMs: IDLE, backgroundLockMs: BACKGROUND });
  });

  it('locks on its own after a suspension that ran no timer, the moment the page is back', async () => {
    const { vault, page } = await open();
    page.hide();
    page.suspend(IDLE * 2);
    expect(vault.isUnlocked()).toBe(true);
    page.show();
    expect(vault.isUnlocked()).toBe(false);
  });
});

describe('the lock when the page is hidden', () => {
  it('locks after the page has been hidden for the background time', async () => {
    const { vault, page } = await open();
    page.hide();
    page.advance(BACKGROUND - 1);
    expect(vault.isUnlocked()).toBe(true);
    page.advance(1);
    expect(vault.isUnlocked()).toBe(false);
  });

  it('stays open for a page hidden and shown again within the background time', async () => {
    const { vault, page } = await open();
    page.hide();
    page.advance(BACKGROUND - 1000);
    page.show();
    page.advance(BACKGROUND);
    expect(vault.isUnlocked()).toBe(true);
  });

  it('counts the background time from when the page was hidden, not from the last hide of a flicker', async () => {
    const { vault, page } = await open();
    page.hide();
    page.advance(BACKGROUND - 1000);
    page.hide();
    page.advance(1000);
    expect(vault.isUnlocked()).toBe(false);
  });

  it('locks when the page is put away', async () => {
    const { vault, page } = await open();
    page.pagehide();
    expect(vault.isUnlocked()).toBe(false);
  });

  it('locks when it is opened on a page that is already hidden, after the background time', async () => {
    const page = fakePage();
    page.hide();
    const vault = deviceVault({
      appId: 'notes',
      appName: 'Notes',
      storage: memoryStorage(),
      environment: page.environment,
      now: page.now,
    });
    await vault.create({ passphrase: PASSPHRASE });
    page.advance(BACKGROUND);
    expect(vault.isUnlocked()).toBe(false);
  });
});

describe('what a lock leaves behind', () => {
  it('stops listening and keeps no timer', async () => {
    const { vault, page } = await open();
    expect(page.listeners()).toBe(2);
    vault.lock();
    expect(page.listeners()).toBe(0);
    expect(page.timers()).toBe(0);
  });

  it('watches again, once, after it is opened again', async () => {
    const { vault, page } = await open();
    vault.lock();
    await vault.unlockWithPassphrase(PASSPHRASE);
    expect(page.listeners()).toBe(2);
    page.advance(IDLE);
    expect(vault.isUnlocked()).toBe(false);
    expect(page.listeners()).toBe(0);
  });

  it('is told of a lock that came from time, not only one asked for', async () => {
    const { vault, page } = await open();
    let locked = 0;
    vault.on('locked', () => locked++);
    page.advance(IDLE);
    expect(locked).toBe(1);
  });
});
