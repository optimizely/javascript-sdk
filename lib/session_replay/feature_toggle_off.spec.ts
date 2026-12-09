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
import { describe, it, expect, vi } from 'vitest';

// Set explicitly so these cases keep testing "off" in a build that turns the toggle on.
vi.mock('../feature_toggle', () => ({ sessionReplay: false }));

import Optimizely from '../optimizely';
import { createSessionReplay } from './session_replay_factory.browser';
import { extractSessionReplay } from './session_replay_factory';
import { getMockProjectConfigManager } from '../tests/mock/mock_project_config_manager';
import { getForwardingEventProcessor } from '../event_processor/event_processor_factory';
import { createProjectConfig } from '../project_config/project_config';
import { UserEvent } from '../event_processor/event_builder/user_event';
import testData from '../tests/test_data';

describe('session replay with the feature toggle off', () => {
  it('createSessionReplay (browser) returns an empty module', () => {
    expect(extractSessionReplay(createSessionReplay())).toBeUndefined();
  });

  it('core never calls a module and sends events unchanged', () => {
    const sessionReplay = {
      getEventAttributes: vi.fn().mockReturnValue({ $opt_tab_id: 'tab-1' }),
      identifyUser: vi.fn(),
    };
    const eventProcessor = getForwardingEventProcessor({
      dispatchEvent: () => Promise.resolve({ statusCode: 200 }),
    });
    const processSpy = vi.spyOn(eventProcessor, 'process');
    const optimizely = new Optimizely({
      clientEngine: 'javascript-sdk',
      projectConfigManager: getMockProjectConfigManager({
        initConfig: createProjectConfig(JSON.stringify(testData.getTestProjectConfig())),
      }),
      eventProcessor,
      sessionReplay,
      disposable: true,
      cmabService: {} as any,
    });

    optimizely.createUserContext('testUser').trackEvent('testEvent');
    optimizely.activate('testExperiment', 'testUser', { browser_type: 'firefox' });

    expect(sessionReplay.getEventAttributes).not.toHaveBeenCalled();
    expect(sessionReplay.identifyUser).not.toHaveBeenCalled();
    expect(processSpy.mock.calls.map(([event]) => (event as UserEvent).user.attributes)).toEqual([
      [],
      [{ entityId: '111094', key: 'browser_type', value: 'firefox' }],
    ]);
  });
});
