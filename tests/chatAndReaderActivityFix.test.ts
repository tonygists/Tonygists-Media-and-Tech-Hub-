import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  READER_ACTIVITY_DISMISSED_KEY,
  LEGACY_READER_ACTIVITY_CLOSED_KEY,
  READER_ACTIVITY_DISMISS_DURATION_MS,
  StorageLike,
  getReaderActivityVisibilityState,
  saveReaderActivityDismissal,
  clearReaderActivityDismissal,
  safeStorageGet,
  safeStorageSet,
  safeStorageRemove,
} from '../src/lib/readerActivityStorage';

class MockStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

class BlockedStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('SecurityError: storage access denied');
  }
  setItem(): void {
    throw new Error('QuotaExceededError: storage blocked');
  }
  removeItem(): void {
    throw new Error('SecurityError: storage access denied');
  }
}

console.log('Running Chatbox & Global Reader Activity Fix Tests...');

// 1. Fresh state starts visible
{
  const store = new MockStorage();
  const state = getReaderActivityVisibilityState(1_700_000_000_000, store);
  assert.equal(state.isDismissed, false);
  assert.equal(state.remainingMs, 0);
}

// 2. Legacy key (e.g. from Firefox before upgrade) does NOT override v2 logic and gets cleaned up
{
  const store = new MockStorage();
  store.setItem(LEGACY_READER_ACTIVITY_CLOSED_KEY, '1700000000000');
  const state = getReaderActivityVisibilityState(1_700_000_001_000, store);
  assert.equal(state.isDismissed, false);
  assert.equal(store.getItem(LEGACY_READER_ACTIVITY_CLOSED_KEY), null);
}

// 3. Dismissing saves timestamp & remains minimized for 24 hours, then auto-restores
{
  const store = new MockStorage();
  const t0 = 1_700_000_000_000;
  saveReaderActivityDismissal(t0, store);

  const raw = store.getItem(READER_ACTIVITY_DISMISSED_KEY);
  assert.ok(raw && raw.includes(String(t0)));

  // 12 hours later -> still minimized (restore globe shown), 12h remaining
  const halfDay = 12 * 60 * 60 * 1000;
  const midState = getReaderActivityVisibilityState(t0 + halfDay, store);
  assert.equal(midState.isDismissed, true);
  assert.equal(midState.remainingMs, halfDay);

  // Exactly 24 hours later -> auto-restored and storage cleaned
  const expiredState = getReaderActivityVisibilityState(t0 + READER_ACTIVITY_DISMISS_DURATION_MS, store);
  assert.equal(expiredState.isDismissed, false);
  assert.equal(expiredState.remainingMs, 0);
  assert.equal(store.getItem(READER_ACTIVITY_DISMISSED_KEY), null);
}

// 4. Immediate restore clears dismissal timestamp
{
  const store = new MockStorage();
  const t0 = 1_700_000_000_000;
  saveReaderActivityDismissal(t0, store);
  assert.equal(getReaderActivityVisibilityState(t0 + 5000, store).isDismissed, true);

  clearReaderActivityDismissal(store);
  assert.equal(getReaderActivityVisibilityState(t0 + 6000, store).isDismissed, false);
  assert.equal(store.getItem(READER_ACTIVITY_DISMISSED_KEY), null);
}

// 5. Boolean or corrupted values cannot permanently hide the widget
{
  const store = new MockStorage();
  for (const badVal of ['true', 'false', 'not-a-number', '{"dismissedAt":"bad"}', '{}', '-50']) {
    store.setItem(READER_ACTIVITY_DISMISSED_KEY, badVal);
    const state = getReaderActivityVisibilityState(1_700_000_000_000, store);
    assert.equal(state.isDismissed, false, `Bad value ${badVal} must not hide widget`);
  }
}

// 6. Blocked storage (e.g. Firefox Strict / Safari Private) never throws JS errors
{
  const blocked = new BlockedStorage();
  assert.doesNotThrow(() => {
    const state = getReaderActivityVisibilityState(1_700_000_000_000, blocked);
    assert.equal(state.isDismissed, false);
    saveReaderActivityDismissal(1_700_000_000_000, blocked);
    clearReaderActivityDismissal(blocked);
    safeStorageSet('k', 'v', blocked);
    assert.equal(safeStorageGet('k', blocked), 'v');
    safeStorageRemove('k', blocked);
    assert.equal(safeStorageGet('k', blocked), null);
  });
}

// 7. Verify LiveChatWidget structural & CSS safeguards
{
  const chatSrc = fs.readFileSync(path.resolve('src/components/LiveChatWidget.tsx'), 'utf8');
  assert.ok(chatSrc.includes('calc(100dvh-10rem)'), 'Chat window should clamp height within dynamic viewport');
  assert.ok(chatSrc.includes('calc(100vw-2rem)'), 'Chat window should clamp width on narrow mobile viewports');
  assert.ok(chatSrc.includes('flex-1 min-h-0 overflow-y-auto overscroll-contain'), 'Conversation area must scroll independently with min-h-0');
  assert.ok(chatSrc.includes('whitespace-pre-wrap break-words [overflow-wrap:anywhere]'), 'Long messages and URLs must wrap naturally');
  assert.ok(chatSrc.includes('aria-label="Minimize support chat"'), 'Minimize button must be present');
  assert.ok(chatSrc.includes('aria-label="Close support chat"'), 'Close button must be present');
  assert.ok(chatSrc.includes('safeStorageGet(') && chatSrc.includes('safeStorageSet('), 'Chat widget must use safe storage helpers');
  assert.ok(!chatSrc.includes('localStorage.getItem') && !chatSrc.includes('localStorage.setItem'), 'Raw unguarded localStorage calls should not remain in LiveChatWidget');
}

// 8. Verify GlobalReaderActivityWidget structural & non-overlap safeguards
{
  const readerSrc = fs.readFileSync(path.resolve('src/components/GlobalReaderActivityWidget.tsx'), 'utf8');
  assert.ok(readerSrc.includes('aria-label="Restore Global Reader Activity"'), 'Minimized floating globe restore button must render when dismissed');
  assert.ok(!readerSrc.includes('if (!isVisible) return null;'), 'Must not return null when minimized');
  assert.ok(!readerSrc.includes('Open TonyGists Live Support Chat'), 'Must not render duplicate overlapping chat button over LiveChatWidget');
  assert.ok(readerSrc.includes('right-[4.5rem] sm:bottom-6 sm:right-[5.5rem]'), 'Widget must sit cleanly left of the chat button with zero overlap');
}

console.log('ALL CHATBOX & GLOBAL READER ACTIVITY FIX TESTS PASSED!');
