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
import { getOrCreateTabId, TAB_ID_STORAGE_KEY, TAB_ID_WINDOW_KEY } from './tab_id.browser';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type TabWindow = Window & { [TAB_ID_WINDOW_KEY]?: unknown };

const readRecord = () => JSON.parse(window.sessionStorage.getItem(TAB_ID_STORAGE_KEY)!);

describe('getOrCreateTabId', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    delete (window as TabWindow)[TAB_ID_WINDOW_KEY];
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

  it('adopts an id stored earlier in the tab (by a previous page or the recorder)', () => {
    window.sessionStorage.setItem(
      TAB_ID_STORAGE_KEY,
      JSON.stringify({ v: 1, id: 'stored-id', created_at: 123 })
    );

    expect(getOrCreateTabId()).toBe('stored-id');
    expect((window as TabWindow)[TAB_ID_WINDOW_KEY]).toBe('stored-id');
    // the stored record is not rewritten
    expect(readRecord()).toEqual({ v: 1, id: 'stored-id', created_at: 123 });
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

    const id = getOrCreateTabId();

    expect(id).toMatch(UUID_REGEX);
    expect(getOrCreateTabId()).toBe(id);
  });
});
