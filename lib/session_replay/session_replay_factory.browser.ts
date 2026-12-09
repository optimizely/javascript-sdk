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
import { UserAttributes } from '../shared_types';
import { sessionReplay } from '../feature_toggle';
import { SessionReplayManager } from './session_replay';
import { OpaqueSessionReplay, wrapSessionReplay } from './session_replay_factory';
import { getOrCreateTabId } from './tab_id.browser';
import { Platform } from '../platform_support';

export const TAB_ID_ATTRIBUTE = '$opt_tab_id';

// What window.optiIQ can be: a plain array or the loader snippet's stub queue (also an array)
// before the recorder bundle has loaded, or the recorder's API object after it has.
type OptiIQ = unknown[] | { setVisitorId?: (visitorId: string) => void };
type OptiIQWindow = Window & { optiIQ?: OptiIQ };

// The user ID last sent to each recorder queue or API object. It's shared by every module from this
// SDK copy, so with several clients on one page a module doesn't skip an ID that another client has
// replaced in the meantime. When the recorder loads and replaces the queue with its API object, the
// next user ID is sent once more; the recorder ignores an ID it already has.
const lastForwardedUserIds = new WeakMap<object, string>();

export class BrowserSessionReplay implements SessionReplayManager {
  constructor() {
    // Resolve the tab ID when the module is created, not at the first event, so the tab is marked
    // open early and a tab duplicated before the app's first decision still gets its own ID.
    getOrCreateTabId();
  }

  getEventAttributes(): UserAttributes | undefined {
    const tabId = getOrCreateTabId();
    return tabId ? { [TAB_ID_ATTRIBUTE]: tabId } : undefined;
  }

  identifyUser(userId: string): void {
    if (typeof window === 'undefined') {
      return;
    }

    const optiIQWindow = window as OptiIQWindow;
    // A plain array is a valid queue before the snippet runs: the snippet keeps its entries and the
    // recorder replays them when it loads.
    const optiIQ = (optiIQWindow.optiIQ = optiIQWindow.optiIQ || []);
    if (lastForwardedUserIds.get(optiIQ) === userId) {
      return;
    }

    if (Array.isArray(optiIQ)) {
      optiIQ.push(['setVisitorId', userId]);
    } else if (typeof optiIQ.setVisitorId === 'function') {
      optiIQ.setVisitorId(userId);
    }

    lastForwardedUserIds.set(optiIQ, userId);
  }
}

/**
 * Creates the session replay module. Pass it to createInstance as `sessionReplay`. While it is
 * configured, every impression and conversion carries the tab ID shared with the session replay
 * recorder (`$opt_tab_id`), and each user context's ID is forwarded to the recorder.
 */
export const createSessionReplay = (): OpaqueSessionReplay => {
  if (!sessionReplay) {
    return wrapSessionReplay(undefined);
  }
  return wrapSessionReplay(new BrowserSessionReplay());
};

export const __platforms: Platform[] = ['browser'];
