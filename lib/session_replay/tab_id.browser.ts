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
import { uuid } from '../utils/fns';
import { Platform } from '../platform_support';

/**
 * Tab ID contract shared with the session replay recorder (iq-js-client), which runs the same
 * algorithm. Whichever script runs first on a page creates or adopts the ID and the other reuses it,
 * so the SDK's events and the recording can be joined on it. Neither script waits for the other.
 * Spec: "Spike: tab identity in the IQ client" (Data Moat, ODPENG Confluence).
 *
 *   storage:  sessionStorage['oiq_tab'] = {"v":1,"id":"<uuid>","created_at":<ms>}
 *             sessionStorage['oiq_tab_alive'] = "1" while a page of this tab is open
 *   per page: window.__oiqTabId, so later calls and the other script skip storage, and pages
 *             with blocked storage still agree
 *   lifetime: the tab. It survives reloads and same-origin navigation.
 *
 * The browser copies sessionStorage into a duplicated tab, a ctrl-clicked link or window.open.
 * The alive key tells the copy apart from a reload:
 *   - stored ID, no alive key: the previous page cleared it on pagehide, so this is a reload or a
 *     navigation in the same tab. Keep the ID.
 *   - stored ID and the alive key: the storage was copied from a tab that is still open. New ID.
 *   - no stored ID: a new tab. New ID.
 * pageshow sets the key again for a page restored from the back/forward cache. A lost pagehide
 * (a crash or a killed mobile tab) splits one tab into two IDs, never merges two tabs into one.
 */

export const TAB_ID_STORAGE_KEY = 'oiq_tab';
export const TAB_ID_ALIVE_KEY = 'oiq_tab_alive';
export const TAB_ID_WINDOW_KEY = '__oiqTabId';
export const TAB_ID_CONTRACT_VERSION = 1;

type TabIdRecord = {
  v: typeof TAB_ID_CONTRACT_VERSION;
  id: string;
  created_at: number;
};

type TabIdWindow = Window & { [TAB_ID_WINDOW_KEY]?: unknown };

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

const readStoredTabId = (): string | undefined => {
  try {
    const raw = window.sessionStorage.getItem(TAB_ID_STORAGE_KEY);
    if (!raw) {
      return undefined;
    }
    const record = JSON.parse(raw) as Partial<TabIdRecord> | null;
    // an unknown version is treated as missing
    if (record && record.v === TAB_ID_CONTRACT_VERSION && isNonEmptyString(record.id)) {
      return record.id;
    }
  } catch {
    // storage blocked or the value is corrupt: treat as missing
  }
  return undefined;
};

const isMarkedAlive = (): boolean => {
  try {
    return window.sessionStorage.getItem(TAB_ID_ALIVE_KEY) !== null;
  } catch {
    return false;
  }
};

const storeTabId = (id: string): void => {
  const record: TabIdRecord = { v: TAB_ID_CONTRACT_VERSION, id, created_at: Date.now() };
  try {
    window.sessionStorage.setItem(TAB_ID_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // storage blocked: the window cache still keeps this page consistent
  }
};

const markAlive = (): void => {
  try {
    window.sessionStorage.setItem(TAB_ID_ALIVE_KEY, '1');
  } catch {
    // storage blocked
  }
};

const clearAlive = (): void => {
  try {
    window.sessionStorage.removeItem(TAB_ID_ALIVE_KEY);
  } catch {
    // storage blocked
  }
};

/**
 * Returns the current tab's ID, creating and storing it on the first call on a page. Synchronous.
 * Returns undefined only outside a browser.
 */
export const getOrCreateTabId = (): string | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }

  const tabWindow = window as TabIdWindow;
  const cached = tabWindow[TAB_ID_WINDOW_KEY];
  if (isNonEmptyString(cached)) {
    return cached;
  }

  const stored = readStoredTabId();
  let id: string;
  if (stored && !isMarkedAlive()) {
    id = stored;
  } else {
    // The record is written only for a new ID, so created_at keeps the tab's start time.
    id = uuid();
    storeTabId(id);
  }

  markAlive();
  tabWindow[TAB_ID_WINDOW_KEY] = id;
  window.addEventListener('pagehide', clearAlive);
  window.addEventListener('pageshow', markAlive);
  return id;
};

export const __platforms: Platform[] = ['browser'];
