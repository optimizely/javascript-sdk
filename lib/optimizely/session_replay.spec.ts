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
import { describe, it, expect, vi, beforeEach } from 'vitest';

// The toggle is off on master, so turn it on to test the feature. Use a fixed value: the browser
// test harness reads a mocked export once, when the module loads.
vi.mock('../feature_toggle', () => ({ sessionReplay: true }));

import Optimizely from '.';
import { getMockProjectConfigManager } from '../tests/mock/mock_project_config_manager';
import { getMockLogger } from '../tests/mock/mock_logger';
import * as jsonSchemaValidator from '../utils/json_schema_validator';
import testData from '../tests/test_data';
import { getForwardingEventProcessor } from '../event_processor/event_processor_factory';
import { createProjectConfig } from '../project_config/project_config';
import { getDecisionTestDatafile } from '../tests/decision_test_datafile';
import { Value } from '../utils/promise/operation_value';
import { DECISION_SOURCES } from '../utils/enums';
import { UserEvent } from '../event_processor/event_builder/user_event';
import { NOTIFICATION_TYPES } from '../notification_center/type';
import { SessionReplayManager } from '../session_replay/session_replay';
import { VuidManager } from '../vuid/vuid_manager';
import { SESSION_REPLAY_ATTRIBUTE_REPLACED } from 'log_message';

const TAB_ATTRIBUTE = { entityId: '$opt_tab_id', key: '$opt_tab_id', value: 'tab-1' };

const getMockSessionReplay = () => ({
  getEventAttributes: vi.fn().mockReturnValue({ $opt_tab_id: 'tab-1' }),
  identifyUser: vi.fn(),
});

type MockSessionReplay = ReturnType<typeof getMockSessionReplay>;

const createClient = ({
  sessionReplay,
  datafile = testData.getTestProjectConfig(),
  vuidManager,
}: {
  sessionReplay?: SessionReplayManager;
  datafile?: unknown;
  vuidManager?: VuidManager;
} = {}) => {
  const eventProcessor = getForwardingEventProcessor({
    dispatchEvent: () => Promise.resolve({ statusCode: 200 }),
  });
  const processSpy = vi.spyOn(eventProcessor, 'process');
  const logger = getMockLogger();
  const errorNotifier = { notify: vi.fn(), child: vi.fn() };

  const optimizely = new Optimizely({
    clientEngine: 'javascript-sdk',
    projectConfigManager: getMockProjectConfigManager({
      initConfig: createProjectConfig(JSON.stringify(datafile)),
    }),
    eventProcessor,
    jsonSchemaValidator,
    logger,
    errorNotifier,
    sessionReplay,
    vuidManager,
    disposable: true,
    cmabService: {} as any,
  });

  const events = () => processSpy.mock.calls.map(([event]) => event as UserEvent);
  return { optimizely, events, logger, errorNotifier };
};

// decide through a stubbed decision service, as other decide tests in index.spec.ts do
const decideFlag1 = async (optimizely: Optimizely, attributes: Record<string, string> = {}) => {
  const projectConfig = optimizely.getProjectConfig()!;
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  vi.spyOn(optimizely.decisionService, 'resolveVariationsForFeatureList').mockImplementation(() => {
    return Value.of('async', [{
      error: false,
      result: {
        variation: projectConfig.variationIdMap['5003'],
        experiment: projectConfig.experimentKeyMap['exp_3'],
        decisionSource: DECISION_SOURCES.FEATURE_TEST,
      },
      reasons: [],
    }]);
  });

  const user = optimizely.createUserContext('tester', attributes);
  return optimizely.decideAsync(user, 'flag_1', []);
};

describe('Optimizely session replay hook', () => {
  let sessionReplay: MockSessionReplay;

  beforeEach(() => {
    sessionReplay = getMockSessionReplay();
  });

  describe('event attributes', () => {
    it('stamps impressions from decide', async () => {
      const { optimizely, events } = createClient({ sessionReplay, datafile: getDecisionTestDatafile() });

      const decision = await decideFlag1(optimizely, { country: 'BD' });

      expect(decision.ruleKey).toBe('exp_3');
      expect(events()).toHaveLength(1);
      expect(events()[0].type).toBe('impression');
      expect(events()[0].user.attributes).toContainEqual(TAB_ATTRIBUTE);
    });

    it('stamps impressions from activate', () => {
      const { optimizely, events } = createClient({ sessionReplay });

      expect(optimizely.activate('testExperiment', 'testUser', { browser_type: 'firefox' })).not.toBeNull();

      expect(events()).toHaveLength(1);
      expect(events()[0].user.attributes).toEqual([
        { entityId: '111094', key: 'browser_type', value: 'firefox' },
        TAB_ATTRIBUTE,
      ]);
    });

    it('stamps conversions from track and userContext.trackEvent', () => {
      const { optimizely, events } = createClient({ sessionReplay });

      optimizely.track('testEvent', 'testUser');
      optimizely.createUserContext('testUser').trackEvent('testEvent');

      expect(events().map((e) => e.type)).toEqual(['conversion', 'conversion']);
      for (const event of events()) {
        expect(event.user.attributes).toEqual([TAB_ATTRIBUTE]);
      }
    });

    it('asks the module while each event is built, so each event keeps its own value', () => {
      sessionReplay.getEventAttributes
        .mockReturnValueOnce({ $opt_tab_id: 'tab-a' })
        .mockReturnValueOnce({ $opt_tab_id: 'tab-b' });
      const { optimizely, events } = createClient({ sessionReplay });

      optimizely.track('testEvent', 'testUser');
      optimizely.track('testEvent', 'testUser');

      expect(events().map((e) => e.user.attributes[0].value)).toEqual(['tab-a', 'tab-b']);
    });

    it("replaces the caller's value for a module attribute and logs a warning", () => {
      const { optimizely, events, logger } = createClient({ sessionReplay });

      optimizely.track('testEvent', 'testUser', { $opt_tab_id: 'customer-value' });

      expect(events()[0].user.attributes).toEqual([TAB_ATTRIBUTE]);
      expect(logger.warn).toHaveBeenCalledWith(SESSION_REPLAY_ATTRIBUTE_REPLACED, '$opt_tab_id', 'testUser');
    });

    it('does not warn when the caller set the same value', () => {
      const { optimizely, logger } = createClient({ sessionReplay });

      optimizely.track('testEvent', 'testUser', { $opt_tab_id: 'tab-1' });

      expect(logger.warn).not.toHaveBeenCalledWith(SESSION_REPLAY_ATTRIBUTE_REPLACED, expect.anything(), expect.anything());
    });

    it("keeps the caller's attributes in the notification payload; logEvent has the stamped event", () => {
      const { optimizely } = createClient({ sessionReplay });
      const listener = vi.fn();
      optimizely.notificationCenter.addNotificationListener(NOTIFICATION_TYPES.TRACK, listener);

      optimizely.track('testEvent', 'testUser', { browser_type: 'firefox' });

      const payload = listener.mock.calls[0][0];
      expect(payload.attributes).toEqual({ browser_type: 'firefox' });
      const visitor = payload.logEvent.params.visitors[0];
      expect(visitor.attributes).toContainEqual(expect.objectContaining({ key: '$opt_tab_id', value: 'tab-1' }));
    });

    it("keeps the caller's attributes in the activate notification payload", () => {
      const { optimizely } = createClient({ sessionReplay });
      const listener = vi.fn();
      optimizely.notificationCenter.addNotificationListener(NOTIFICATION_TYPES.ACTIVATE, listener);
      const attributes = { browser_type: 'firefox' };

      optimizely.activate('testExperiment', 'testUser', attributes);

      const payload = listener.mock.calls[0][0];
      expect(payload.attributes).toEqual({ browser_type: 'firefox' });
      expect(attributes).toEqual({ browser_type: 'firefox' });
      const visitor = payload.logEvent.params.visitors[0];
      expect(visitor.attributes).toContainEqual(expect.objectContaining({ key: '$opt_tab_id', value: 'tab-1' }));
    });

    it('sends the event without module attributes when the module throws, and reports the error', async () => {
      sessionReplay.getEventAttributes.mockImplementation(() => {
        throw new Error('module failure');
      });
      const { optimizely, events, errorNotifier } = createClient({ sessionReplay, datafile: getDecisionTestDatafile() });

      const decision = await decideFlag1(optimizely, { country: 'BD' });

      expect(decision.ruleKey).toBe('exp_3');
      expect(events()).toHaveLength(1);
      expect(events()[0].user.attributes).not.toContainEqual(expect.objectContaining({ key: '$opt_tab_id' }));
      expect(errorNotifier.notify).toHaveBeenCalledWith(new Error('module failure'));
    });

    it('sends the event unchanged when the module returns no attributes', () => {
      sessionReplay.getEventAttributes.mockReturnValue(undefined);
      const { optimizely, events } = createClient({ sessionReplay });

      optimizely.track('testEvent', 'testUser', { browser_type: 'firefox' });

      expect(events()[0].user.attributes).toEqual([{ entityId: '111094', key: 'browser_type', value: 'firefox' }]);
    });
  });

  describe('createUserContext', () => {
    it('passes the user id to the module straight away, before the client is ready', () => {
      const { optimizely } = createClient({ sessionReplay });

      optimizely.createUserContext('user-1');

      expect(sessionReplay.identifyUser).toHaveBeenCalledExactlyOnceWith('user-1');
    });

    it('passes the VUID when no user id is given', () => {
      const vuidManager = { getVuid: () => 'vuid_123', initialize: () => Promise.resolve() } as unknown as VuidManager;
      const { optimizely } = createClient({ sessionReplay, vuidManager });

      optimizely.createUserContext();

      expect(sessionReplay.identifyUser).toHaveBeenCalledExactlyOnceWith('vuid_123');
    });

    it('passes every context, leaving repeat handling to the module', () => {
      const { optimizely } = createClient({ sessionReplay });

      optimizely.createUserContext('user-1');
      optimizely.createUserContext('user-1', { browser_type: 'firefox' });

      expect(sessionReplay.identifyUser).toHaveBeenCalledTimes(2);
    });

    it('does not call the module for an invalid user id', () => {
      const { optimizely } = createClient({ sessionReplay });

      expect(() => optimizely.createUserContext(42 as any)).toThrow();
      expect(sessionReplay.identifyUser).not.toHaveBeenCalled();
    });

    it('still returns the context when the module throws, and reports the error', () => {
      sessionReplay.identifyUser.mockImplementation(() => {
        throw new Error('module failure');
      });
      const { optimizely, errorNotifier } = createClient({ sessionReplay });

      const user = optimizely.createUserContext('user-1');

      expect(user.getUserId()).toBe('user-1');
      expect(errorNotifier.notify).toHaveBeenCalledWith(new Error('module failure'));
    });
  });

  describe('without the module', () => {
    it('sends events unchanged', () => {
      const { optimizely, events } = createClient();

      optimizely.createUserContext('testUser').trackEvent('testEvent');
      optimizely.activate('testExperiment', 'testUser', { browser_type: 'firefox' });

      expect(events().map((e) => e.user.attributes)).toEqual([
        [],
        [{ entityId: '111094', key: 'browser_type', value: 'firefox' }],
      ]);
    });
  });
});
