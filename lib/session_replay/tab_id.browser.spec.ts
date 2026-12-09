/**
 * Copyright 2026, Optimizely
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getOrCreateTabId, TAB_ID_ALIVE_KEY, TAB_ID_STORAGE_KEY, TAB_ID_WINDOW_KEY } from './tab_id.browser';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type TabWindow = Window & { [TAB_ID_WINDOW_KEY]?: unknown };

const readRecord = () => JSON.parse(window.sessionStorage.getItem(TAB_ID_STORAGE_KEY)!);
const storeRecord = (id: string, createdAt = 123) =>
  window.sessionStorage.setItem(TAB_ID_STORAGE_KEY, JSON.stringify({ v: 1, id, created_at: createdAt }));

// A new page load in the same tab: the window cache is gone, sessionStorage stays.
const newPageInSameTab = () => {
  delete (window as TabWindow)[TAB_ID_WINDOW_KEY];
};

describe('getOrCreateTabId', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    newPageInSameTab();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a uuid v4, stores it as a versioned record and caches it on window', () => {
    const before = Date.now();
    const id = getOrCreateTabId();

    expect(id).toMatch(UUID_REGEX);
    const record = readRecord();
    expect(record.v).toBe(1);
    expect(record.id).toBe(id);
    expect(record.created_at).toBeGreaterThanOrEqual(before);
    expect(record.created_at).toBeLessThanOrEqual(Date.now());
    expect((window as TabWindow)[TAB_ID_WINDOW_KEY]).toBe(id);
  });

  it('marks the tab as open', () => {
    getOrCreateTabId();
    expect(window.sessionStorage.getItem(TAB_ID_ALIVE_KEY)).toBe('1');
  });

  it('returns the same id on every call', () => {
    const id = getOrCreateTabId();
    expect(getOrCreateTabId()).toBe(id);
    expect(getOrCreateTabId()).toBe(id);
  });

  it('uses the window cache without reading storage', () => {
    (window as TabWindow)[TAB_ID_WINDOW_KEY] = 'set-by-the-recorder';
    const getItem = vi.spyOn(Storage.prototype, 'getItem');

    expect(getOrCreateTabId()).toBe('set-by-the-recorder');
    expect(getItem).not.toHaveBeenCalled();
  });

  // The cases the recorder's copy of the contract has to answer the same way.
  describe('what the stored state means', () => {
    it.each([
      ['a stored id with no alive key (reload or navigation in the tab)', true, false, 'keep'],
      ['a stored id with the alive key (copied from a tab that is still open)', true, true, 'new'],
      ['no stored id (a new tab)', false, false, 'new'],
      ['no stored id but an alive key', false, true, 'new'],
    ])('%s', (_, hasRecord, alive, expected) => {
      if (hasRecord) storeRecord('stored-id');
      if (alive) window.sessionStorage.setItem(TAB_ID_ALIVE_KEY, '1');

      const id = getOrCreateTabId();

      if (expected === 'keep') {
        expect(id).toBe('stored-id');
        // the stored record is not rewritten, so created_at keeps the tab's start time
        expect(readRecord()).toEqual({ v: 1, id: 'stored-id', created_at: 123 });
      } else {
        expect(id).toMatch(UUID_REGEX);
        expect(readRecord()).toMatchObject({ v: 1, id });
      }
      expect((window as TabWindow)[TAB_ID_WINDOW_KEY]).toBe(id);
      expect(window.sessionStorage.getItem(TAB_ID_ALIVE_KEY)).toBe('1');
    });
  });

  it('keeps the id across a reload: pagehide clears the alive key', () => {
    const id = getOrCreateTabId();

    window.dispatchEvent(new Event('pagehide'));
    expect(window.sessionStorage.getItem(TAB_ID_ALIVE_KEY)).toBeNull();
    newPageInSameTab();

    expect(getOrCreateTabId()).toBe(id);
  });

  it('gives a copy of a page restored from the back/forward cache its own id: pageshow sets the alive key again', () => {
    const id = getOrCreateTabId();
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pageshow'));
    expect(window.sessionStorage.getItem(TAB_ID_ALIVE_KEY)).toBe('1');

    // the visitor duplicates the restored tab: the copy starts with this storage
    newPageInSameTab();
    const copyId = getOrCreateTabId();

    expect(copyId).toMatch(UUID_REGEX);
    expect(copyId).not.toBe(id);
  });

  it.each([
    ['an unknown version', JSON.stringify({ v: 2, id: 'future-id', created_at: 1 })],
    ['an empty id', JSON.stringify({ v: 1, id: '', created_at: 1 })],
    ['a non-string id', JSON.stringify({ v: 1, id: 42, created_at: 1 })],
    ['corrupt JSON', '{not json'],
    ['JSON null', 'null'],
  ])('treats %s as missing and creates a new id', (_, stored) => {
    window.sessionStorage.setItem(TAB_ID_STORAGE_KEY, stored);

    const id = getOrCreateTabId();

    expect(id).toMatch(UUID_REGEX);
    expect(readRecord()).toMatchObject({ v: 1, id });
  });

  it('ignores a non-string window cache', () => {
    (window as TabWindow)[TAB_ID_WINDOW_KEY] = 42;
    expect(getOrCreateTabId()).toMatch(UUID_REGEX);
  });

  it('still returns one consistent id for the page when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    const id = getOrCreateTabId();

    expect(id).toMatch(UUID_REGEX);
    expect(getOrCreateTabId()).toBe(id);
    expect(() => window.dispatchEvent(new Event('pagehide'))).not.toThrow();
  });
});
