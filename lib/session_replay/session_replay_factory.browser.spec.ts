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
import { describe, it, expect, beforeEach, vi } from 'vitest';

// The toggle is off on master, so turn it on to test the feature. Use a fixed value: the browser
// test harness reads a mocked export once, when the module loads.
vi.mock('../feature_toggle', () => ({ sessionReplay: true }));

import { createSessionReplay, BrowserSessionReplay, TAB_ID_ATTRIBUTE } from './session_replay_factory.browser';
import { extractSessionReplay } from './session_replay_factory';
import { TAB_ID_ALIVE_KEY, TAB_ID_STORAGE_KEY, TAB_ID_WINDOW_KEY } from './tab_id.browser';

type TestWindow = Window & { optiIQ?: unknown; [TAB_ID_WINDOW_KEY]?: unknown };

describe('createSessionReplay (browser)', () => {
  it('returns the browser module while the feature toggle is on', () => {
    expect(extractSessionReplay(createSessionReplay())).toBeInstanceOf(BrowserSessionReplay);
  });
});

describe('BrowserSessionReplay', () => {
  const testWindow = window as TestWindow;

  beforeEach(() => {
    window.sessionStorage.clear();
    delete testWindow[TAB_ID_WINDOW_KEY];
    delete testWindow.optiIQ;
  });

  it('resolves the tab id and marks the tab open when it is created, before any event', () => {
    new BrowserSessionReplay();

    expect(testWindow[TAB_ID_WINDOW_KEY]).toEqual(expect.any(String));
    expect(JSON.parse(window.sessionStorage.getItem(TAB_ID_STORAGE_KEY)!).id).toBe(testWindow[TAB_ID_WINDOW_KEY]);
    expect(window.sessionStorage.getItem(TAB_ID_ALIVE_KEY)).toBe('1');
  });

  describe('getEventAttributes', () => {
    it('returns the shared tab id as $opt_tab_id', () => {
      const attributes = new BrowserSessionReplay().getEventAttributes();

      expect(Object.keys(attributes!)).toEqual([TAB_ID_ATTRIBUTE]);
      expect(TAB_ID_ATTRIBUTE).toBe('$opt_tab_id');
      expect(attributes![TAB_ID_ATTRIBUTE]).toBe(testWindow[TAB_ID_WINDOW_KEY]);
      expect(JSON.parse(window.sessionStorage.getItem(TAB_ID_STORAGE_KEY)!).id).toBe(attributes![TAB_ID_ATTRIBUTE]);
    });

    it('adopts a tab id the recorder created first', () => {
      testWindow[TAB_ID_WINDOW_KEY] = 'recorder-tab';
      expect(new BrowserSessionReplay().getEventAttributes()).toEqual({ [TAB_ID_ATTRIBUTE]: 'recorder-tab' });
    });

    it('returns the same tab id from separate instances on the same page', () => {
      expect(new BrowserSessionReplay().getEventAttributes()).toEqual(new BrowserSessionReplay().getEventAttributes());
    });
  });

  describe('identifyUser', () => {
    it('creates the optiIQ queue if the recorder snippet has not run', () => {
      new BrowserSessionReplay().identifyUser('user-1');
      expect(testWindow.optiIQ).toEqual([['setVisitorId', 'user-1']]);
    });

    it('pushes onto the snippet stub queue, keeping its entries', () => {
      const stub: unknown[] & { methods?: string[] } = [['initialize']];
      stub.methods = ['initialize', 'event', 'setConsentStatus'];
      testWindow.optiIQ = stub;

      new BrowserSessionReplay().identifyUser('user-1');

      expect(testWindow.optiIQ).toBe(stub);
      expect([...stub]).toEqual([['initialize'], ['setVisitorId', 'user-1']]);
    });

    it('keeps only the latest id in the queue, from this or another module', () => {
      testWindow.optiIQ = [['initialize']];
      const first = new BrowserSessionReplay();
      const second = new BrowserSessionReplay();

      first.identifyUser('user-1');
      (testWindow.optiIQ as unknown[]).push(['event', 'click']);
      first.identifyUser('user-2');
      second.identifyUser('user-3');

      expect(testWindow.optiIQ).toEqual([['initialize'], ['event', 'click'], ['setVisitorId', 'user-3']]);
    });

    it("leaves other code's queued setVisitorId and queues the new id after it", () => {
      const queue: unknown[] = [];
      testWindow.optiIQ = queue;
      const module = new BrowserSessionReplay();

      module.identifyUser('user-1');
      queue.push(['setVisitorId', 'page-id']);
      module.identifyUser('user-2');

      expect(queue).toEqual([['setVisitorId', 'page-id'], ['setVisitorId', 'user-2']]);
    });

    it('queues the id again if its earlier entry was removed from the queue', () => {
      const queue: unknown[] = [];
      testWindow.optiIQ = queue;
      const module = new BrowserSessionReplay();

      module.identifyUser('user-1');
      queue.length = 0;
      module.identifyUser('user-2');

      expect(queue).toEqual([['setVisitorId', 'user-2']]);
    });

    it('calls setVisitorId once the recorder has loaded', () => {
      const api = { setVisitorId: vi.fn() };
      testWindow.optiIQ = api;

      new BrowserSessionReplay().identifyUser('user-1');

      expect(api.setVisitorId).toHaveBeenCalledExactlyOnceWith('user-1');
    });

    it('does nothing if the loaded recorder has no setVisitorId', () => {
      const api = { event: vi.fn() };
      testWindow.optiIQ = api;

      expect(() => new BrowserSessionReplay().identifyUser('user-1')).not.toThrow();
      expect(testWindow.optiIQ).toBe(api);
    });

    it('skips an id equal to the one forwarded last, and forwards every change', () => {
      const api = { setVisitorId: vi.fn() };
      testWindow.optiIQ = api;
      const module = new BrowserSessionReplay();

      module.identifyUser('anon-1');
      module.identifyUser('anon-1');
      module.identifyUser('member-1');
      module.identifyUser('member-1');
      module.identifyUser('anon-1');

      expect(api.setVisitorId.mock.calls).toEqual([['anon-1'], ['member-1'], ['anon-1']]);
    });

    it('shares the last forwarded id between modules, so interleaved clients leave the latest id', () => {
      const api = { setVisitorId: vi.fn() };
      testWindow.optiIQ = api;
      const first = new BrowserSessionReplay();
      const second = new BrowserSessionReplay();

      first.identifyUser('user-a');
      second.identifyUser('user-b');
      first.identifyUser('user-a');
      second.identifyUser('user-a');

      expect(api.setVisitorId.mock.calls).toEqual([['user-a'], ['user-b'], ['user-a']]);
    });

    it('sends the id once more after the recorder replaces the queue with its API', () => {
      const module = new BrowserSessionReplay();
      module.identifyUser('user-1');
      expect(testWindow.optiIQ).toEqual([['setVisitorId', 'user-1']]);

      const api = { setVisitorId: vi.fn() };
      testWindow.optiIQ = api;
      module.identifyUser('user-1');
      module.identifyUser('user-1');

      expect(api.setVisitorId).toHaveBeenCalledExactlyOnceWith('user-1');
    });

    it('retries an id whose forwarding threw', () => {
      const api = {
        setVisitorId: vi.fn().mockImplementationOnce(() => {
          throw new Error('recorder error');
        }),
      };
      testWindow.optiIQ = api;
      const module = new BrowserSessionReplay();

      expect(() => module.identifyUser('user-1')).toThrow('recorder error');
      module.identifyUser('user-1');

      expect(api.setVisitorId).toHaveBeenCalledTimes(2);
    });
  });
});
