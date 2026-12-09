import { describe, it, expect, vi } from 'vitest';
import { buildImpressionEvent, buildConversionEvent } from './user_event';
import { createProjectConfig, ProjectConfig } from '../../project_config/project_config';
import { DecisionObj } from '../../core/decision_service';
import testData from '../../tests/test_data';

describe('buildImpressionEvent', () => {
  it('should use correct region from projectConfig in event context', () => {
    const projectConfig = createProjectConfig(
      JSON.stringify(testData.getTestProjectConfig()),
    )

    const experiment = projectConfig.experiments[0];
    const variation = experiment.variations[0];

    const decisionObj = {
      experiment,
      variation,
      decisionSource: 'experiment',
    } as DecisionObj;


    const impressionEvent = buildImpressionEvent({
      configObj: projectConfig,
      decisionObj,
      userId: 'test_user',
      flagKey: 'test_flag',
      enabled: true,
      clientEngine: 'node-sdk',
      clientVersion: '1.0.0',
    });

    expect(impressionEvent.context.region).toBe('US');

    projectConfig.region = 'EU';
    
    const impressionEventEU = buildImpressionEvent({
      configObj: projectConfig,
      decisionObj,
      userId: 'test_user',
      flagKey: 'test_flag',
      enabled: true,
      clientEngine: 'node-sdk',
      clientVersion: '1.0.0', 
    });

    expect(impressionEventEU.context.region).toBe('EU');
  });
});

describe('buildConversionEvent', () => {
  it('should use correct region from projectConfig in event context', () => {
    const projectConfig = createProjectConfig(
      JSON.stringify(testData.getTestProjectConfig()),
    )

    const conversionEvent = buildConversionEvent({
      configObj: projectConfig,
      userId: 'test_user',
      eventKey: 'test_event',
      eventTags: { revenue: 1000 },
      clientEngine: 'node-sdk',
      clientVersion: '1.0.0',
    });

    expect(conversionEvent.context.region).toBe('US');

    projectConfig.region = 'EU';
    
    const conversionEventEU = buildConversionEvent({
      configObj: projectConfig,
      userId: 'test_user',
      eventKey: 'test_event',
      eventTags: { revenue: 1000 },
      clientEngine: 'node-sdk',
      clientVersion: '1.0.0',
    });

    expect(conversionEventEU.context.region).toBe('EU');
  });
});

describe('extraAttributes', () => {
  const projectConfig = createProjectConfig(JSON.stringify(testData.getTestProjectConfig()));
  const experiment = projectConfig.experiments[0];
  const decisionObj = {
    experiment,
    variation: experiment.variations[0],
    decisionSource: 'experiment',
  } as DecisionObj;

  const buildBoth = (userAttributes?: Record<string, string>, extraAttributes?: Record<string, string>) => [
    buildImpressionEvent({
      configObj: projectConfig,
      decisionObj,
      userId: 'test_user',
      flagKey: 'test_flag',
      enabled: true,
      userAttributes,
      extraAttributes,
      clientEngine: 'node-sdk',
      clientVersion: '1.0.0',
    }),
    buildConversionEvent({
      configObj: projectConfig,
      userId: 'test_user',
      eventKey: 'testEvent',
      userAttributes,
      extraAttributes,
      clientEngine: 'node-sdk',
      clientVersion: '1.0.0',
    }),
  ];

  it('adds extra attributes to the visitor attributes, even without user attributes', () => {
    for (const event of buildBoth(undefined, { $opt_tab_id: 'tab-1' })) {
      expect(event.user.attributes).toEqual([{ entityId: '$opt_tab_id', key: '$opt_tab_id', value: 'tab-1' }]);
    }
  });

  it('keeps the user attributes alongside the extra attributes', () => {
    for (const event of buildBoth({ browser_type: 'firefox' }, { $opt_tab_id: 'tab-1' })) {
      expect(event.user.attributes).toEqual([
        { entityId: '111094', key: 'browser_type', value: 'firefox' },
        { entityId: '$opt_tab_id', key: '$opt_tab_id', value: 'tab-1' },
      ]);
    }
  });

  it('replaces a user attribute with the same key', () => {
    for (const event of buildBoth({ $opt_tab_id: 'customer-value' }, { $opt_tab_id: 'tab-1' })) {
      expect(event.user.attributes).toEqual([{ entityId: '$opt_tab_id', key: '$opt_tab_id', value: 'tab-1' }]);
    }
  });

  it('leaves the visitor attributes unchanged without extra attributes', () => {
    const [withoutImpression, withoutConversion] = buildBoth({ browser_type: 'firefox' });
    expect(withoutImpression.user.attributes).toEqual([{ entityId: '111094', key: 'browser_type', value: 'firefox' }]);
    expect(withoutConversion.user.attributes).toEqual(withoutImpression.user.attributes);
  });
});
