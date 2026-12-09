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
 * logic. Whichever script runs first on a page creates the ID and the other adopts it, so the SDK's
 * events and the recording can be joined on it. Neither script waits for the other.
 *
 *   storage:  sessionStorage['optly_tab'] = {"v":1,"id":"<uuid>","created_at":<ms>}
 *   per page: window.__optlyTabId, so later calls and the other script skip storage, and pages
 *             with blocked storage still agree
 *   lifetime: the tab. It survives reloads and same-origin navigation.
 *
 * The names are provisional until the contract is agreed with Data Moat.
 */

export const TAB_ID_STORAGE_KEY = 'optly_tab';
export const TAB_ID_WINDOW_KEY = '__optlyTabId';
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

const storeTabId = (id: string): void => {
  const record: TabIdRecord = { v: TAB_ID_CONTRACT_VERSION, id, created_at: Date.now() };
  try {
    window.sessionStorage.setItem(TAB_ID_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // storage blocked: the window cache still keeps this page consistent
  }
};

/**
 * Returns the current tab's ID, creating and storing it on the first call. Synchronous.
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

  let id = readStoredTabId();
  if (!id) {
    id = uuid();
    storeTabId(id);
  }

  tabWindow[TAB_ID_WINDOW_KEY] = id;
  return id;
};

export const __platforms: Platform[] = ['browser'];
