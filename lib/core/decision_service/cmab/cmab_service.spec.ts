/**
 * Copyright 2025-2026, Optimizely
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

import { DefaultCmabService } from './cmab_service';
import { getMockSyncCache } from '../../../tests/mock/mock_cache';
import { createProjectConfig, ProjectConfig } from '../../../project_config/project_config';
import { Experiment, OptimizelyDecideOption, UserAttributes } from '../../../shared_types';
import OptimizelyUserContext from '../../../optimizely_user_context';
import { validate as uuidValidate } from 'uuid';
import { resolvablePromise } from '../../../utils/promise/resolvablePromise';
import { exhaustMicrotasks } from '../../../tests/testUtils';
import { getTestProjectConfig } from '../../../tests/test_data';
import { DefaultCmabClient } from './cmab_client';
import { getMockAbortableRequest, getMockRequestHandler } from '../../../tests/mock/mock_request_handler';

const mockProjectConfig = (): ProjectConfig => ({
  experimentIdMap: {
    '1234': {
      id: '1234',
      key: 'cmab_1',
      cmab: {
        attributeIds: ['66', '77', '88'],
      }
    },
    '5678': {
      id: '5678',
      key: 'cmab_2',
      cmab: {
        attributeIds: ['66', '99'],
      }
    },
  },
  attributeIdMap: {
    '66': {
      id: '66',
      key: 'country',
    },
    '77': {
      id: '77',
      key: 'age',
    },
    '88': {
      id: '88',
      key: 'language',
    },
    '99': {
      id: '99',
      key: 'gender',
    },
  }
} as any);

const setUseRegion = (config: ProjectConfig, ruleId: string, useRegion: boolean) => {
  const experiment = config.experimentIdMap[ruleId];
  experiment.cmab = { ...experiment.cmab, useRegion } as Experiment['cmab'];
};

const mockRegionProjectConfig = (region: ProjectConfig['region'], useRegion: boolean): ProjectConfig => {
  const config = mockProjectConfig();
  config.region = region;
  setUseRegion(config, '1234', useRegion);
  return config;
};

const mockUserContext = (userId: string, attributes: UserAttributes): OptimizelyUserContext => new OptimizelyUserContext({
  userId,
  attributes,
} as any);

describe('DefaultCmabService', () => {
  it('should fetch and return the variation from cmabClient using correct parameters', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValue('123'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext = mockUserContext('user123', {
      country: 'US',
      age: '25',
      gender: 'male',
    });

    const ruleId = '1234';
    const variation = await cmabService.getDecision(projectConfig, userContext, ruleId, {});

    expect(variation.variationId).toEqual('123');
    expect(uuidValidate(variation.cmabUuid)).toBe(true);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledOnce();
    const [ruleIdArg, userIdArg, attributesArg, cmabUuidArg] = mockCmabClient.fetchDecision.mock.calls[0];
    expect(ruleIdArg).toEqual(ruleId);
    expect(userIdArg).toEqual(userContext.getUserId());
    expect(attributesArg).toEqual({
      '66': 'US',
      '77': '25',
    });
  });

  it('should filter attributes based on experiment cmab attributeIds before fetching variation', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValue('123'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext = mockUserContext('user123', {
      country: 'US',
      age: '25',
      language: 'en',
      gender: 'male'
    });

    await cmabService.getDecision(projectConfig, userContext, '1234', {});
    await cmabService.getDecision(projectConfig, userContext, '5678', {});

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(2);
    expect(mockCmabClient.fetchDecision.mock.calls[0][2]).toEqual({
      '66': 'US',
      '77': '25',
      '88': 'en',
    });
    expect(mockCmabClient.fetchDecision.mock.calls[1][2]).toEqual({
      '66': 'US',
      '99': 'male'
    });
  });

  it('should cache the variation and return the same variation if relevant attributes have not changed', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456')
        .mockResolvedValueOnce('789'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext11 = mockUserContext('user123', {
      country: 'US',
      age: '25',
      language: 'en',
      gender: 'male'
    });

    const variation11 = await cmabService.getDecision(projectConfig, userContext11, '1234', {});

    const userContext12 = mockUserContext('user123', {
      country: 'US',
      age: '25',
      language: 'en',
      gender: 'female'
    });

    const variation12 = await cmabService.getDecision(projectConfig, userContext12, '1234', {});
    expect(variation11.variationId).toEqual('123');
    expect(variation12.variationId).toEqual('123');
    expect(variation11.cmabUuid).toEqual(variation12.cmabUuid);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(1);

    const userContext21 = mockUserContext('user456', {
      country: 'BD',
      age: '30',
    });

    const variation21 = await cmabService.getDecision(projectConfig, userContext21, '5678', {});

    const userContext22 = mockUserContext('user456', {
      country: 'BD',
      age: '35',
    });
    
    const variation22 = await cmabService.getDecision(projectConfig, userContext22, '5678', {});
    expect(variation21.variationId).toEqual('456');
    expect(variation22.variationId).toEqual('456');
    expect(variation21.cmabUuid).toEqual(variation22.cmabUuid);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(2);
  });

  it('should cache the variation and return the same variation if relevant attributes value have not changed but order changed', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456')
        .mockResolvedValueOnce('789'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext11 = mockUserContext('user123', {
      country: 'US',
      age: '25',
      language: 'en',
      gender: 'male'
    });

    const variation11 = await cmabService.getDecision(projectConfig, userContext11, '1234', {});

    const userContext12 = mockUserContext('user123', {
      gender: 'female',
      language: 'en',
      country: 'US',
      age: '25',
    });

    const variation12 = await cmabService.getDecision(projectConfig, userContext12, '1234', {});
    expect(variation11.variationId).toEqual('123');
    expect(variation12.variationId).toEqual('123');
    expect(variation11.cmabUuid).toEqual(variation12.cmabUuid);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(1);
  });

  it('should not mix up the cache between different experiments', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456')
        .mockResolvedValueOnce('789'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext = mockUserContext('user123', {
      country: 'US',
      age: '25',
    });

    const variation1 = await cmabService.getDecision(projectConfig, userContext, '1234', {});

    const variation2 = await cmabService.getDecision(projectConfig, userContext, '5678', {});

    expect(variation1.variationId).toEqual('123');
    expect(variation2.variationId).toEqual('456');
    expect(variation1.cmabUuid).not.toEqual(variation2.cmabUuid);
  });

  it('should not mix up the cache between different users', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456')
        .mockResolvedValueOnce('789'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();

    const userContext1 = mockUserContext('user123', {
      country: 'US',
      age: '25',
    });

    const userContext2 = mockUserContext('user456', {
      country: 'US',
      age: '25',
    });

    const variation1 = await cmabService.getDecision(projectConfig, userContext1, '1234', {});

    const variation2 = await cmabService.getDecision(projectConfig, userContext2, '1234', {});
    expect(variation1.variationId).toEqual('123');
    expect(variation2.variationId).toEqual('456');
    expect(variation1.cmabUuid).not.toEqual(variation2.cmabUuid);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(2);
  });

  it('should invalidate the cache and fetch a new variation if relevant attributes have changed', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext1 = mockUserContext('user123', {
      country: 'US',
      age: '25',
      language: 'en',
      gender: 'male'
    });

    const variation1 = await cmabService.getDecision(projectConfig, userContext1, '1234', {});

    const userContext2 = mockUserContext('user123', {
      country: 'US',
      age: '50',
      language: 'en',
      gender: 'male'
    });

    const variation2 = await cmabService.getDecision(projectConfig, userContext2, '1234', {});
    expect(variation1.variationId).toEqual('123');
    expect(variation2.variationId).toEqual('456');
    expect(variation1.cmabUuid).not.toEqual(variation2.cmabUuid);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(2);
  });

  it('should ignore the cache and fetch variation if IGNORE_CMAB_CACHE option is provided', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext = mockUserContext('user123', {
      country: 'US',
      age: '25',
      language: 'en',
      gender: 'male'
    });

    const variation1 = await cmabService.getDecision(projectConfig, userContext, '1234', {});

    const variation2 = await cmabService.getDecision(projectConfig, userContext, '1234', {
      [OptimizelyDecideOption.IGNORE_CMAB_CACHE]: true,
    });

    const variation3 = await cmabService.getDecision(projectConfig, userContext, '1234', {});

    expect(variation1.variationId).toEqual('123');
    expect(variation2.variationId).toEqual('456');
    expect(variation1.cmabUuid).not.toEqual(variation2.cmabUuid);

    expect(variation3.variationId).toEqual('123');
    expect(variation3.cmabUuid).toEqual(variation1.cmabUuid);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(2);
  });

  it('should reset the cache before fetching variation if RESET_CMAB_CACHE option is provided', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456')
        .mockResolvedValueOnce('789')
        .mockResolvedValueOnce('101112'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext1 = mockUserContext('user123', {
      country: 'US',
      age: '25'
    });

    const userContext2 = mockUserContext('user456', {
      country: 'US',
      age: '50'
    });

    const variation1 = await cmabService.getDecision(projectConfig, userContext1, '1234', {});
    expect(variation1.variationId).toEqual('123');

    const variation2 = await cmabService.getDecision(projectConfig, userContext2, '1234', {});
    expect(variation2.variationId).toEqual('456');

    const variation3 = await cmabService.getDecision(projectConfig, userContext1, '1234', {
      [OptimizelyDecideOption.RESET_CMAB_CACHE]: true,
    });

    expect(variation3.variationId).toEqual('789');

    const variation4 = await cmabService.getDecision(projectConfig, userContext2, '1234', {});
    expect(variation4.variationId).toEqual('101112');
  });

  it('should invalidate the cache and fetch a new variation if INVALIDATE_USER_CMAB_CACHE option is provided', async () => {
    const mockCmabClient = {
      fetchDecision: vi.fn().mockResolvedValueOnce('123')
        .mockResolvedValueOnce('456'),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext = mockUserContext('user123', {
      country: 'US',
      age: '25',
      language: 'en',
      gender: 'male'
    });

    const variation1 = await cmabService.getDecision(projectConfig, userContext, '1234', {});

    const variation2 = await cmabService.getDecision(projectConfig, userContext, '1234', {
      [OptimizelyDecideOption.INVALIDATE_USER_CMAB_CACHE]: true,
    });

    const variation3 = await cmabService.getDecision(projectConfig, userContext, '1234', {});

    expect(variation1.variationId).toEqual('123');
    expect(variation2.variationId).toEqual('456');
    expect(variation1.cmabUuid).not.toEqual(variation2.cmabUuid);
    expect(variation3.variationId).toEqual('456');
    expect(variation2.cmabUuid).toEqual(variation3.cmabUuid);

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(2);
  });

  it('should serialize concurrent calls to getDecision with the same userId and ruleId', async () => {
    const nCall = 10;
    let currentVar = 123;
    const fetchPromises = Array.from({ length: nCall }, () => resolvablePromise());

    let callCount = 0;
    const mockCmabClient = {
      fetchDecision: vi.fn().mockImplementation(async () => {
        const variation = `${currentVar++}`;
        await fetchPromises[callCount++];
        return variation; 
      }),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext = mockUserContext('user123', {});

    const resultPromises = [];
    for (let i = 0; i < nCall; i++) {
      resultPromises.push(cmabService.getDecision(projectConfig, userContext, '1234', {}));
    }

    await exhaustMicrotasks();

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(1);
    
    for(let i = 0; i < nCall; i++) {
      fetchPromises[i].resolve('');
      await exhaustMicrotasks();
      const result = await resultPromises[i];
      expect(result.variationId).toBe('123');
      expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(1);
    }
  });

  it('should not serialize calls to getDecision with different userId or ruleId', async () => {
    let currentVar = 123;
    const mockCmabClient = {
      fetchDecision: vi.fn().mockImplementation(() => Promise.resolve(`${currentVar++}`)),
    };

    const cmabService = new DefaultCmabService({
      cmabCache: getMockSyncCache(),
      cmabClient: mockCmabClient,
    });

    const projectConfig = mockProjectConfig();
    const userContext1 = mockUserContext('user123', {});
    const userContext2 = mockUserContext('user456', {});

    const resultPromises = [];
    resultPromises.push(cmabService.getDecision(projectConfig, userContext1, '1234', {}));
    resultPromises.push(cmabService.getDecision(projectConfig, userContext1, '5678', {}));
    resultPromises.push(cmabService.getDecision(projectConfig, userContext2, '1234', {}));
    resultPromises.push(cmabService.getDecision(projectConfig, userContext2, '5678', {}));

    await exhaustMicrotasks();

    expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(4);

    for(let i = 0; i < resultPromises.length; i++) {
      const result = await resultPromises[i];
      expect(result.variationId).toBe(`${123 + i}`);
    }
  });

  describe('region', () => {
    const getRegionArg = (fetchDecision: ReturnType<typeof vi.fn>, call = 0) => fetchDecision.mock.calls[call][4];

    it('should pass US region to cmabClient for a non-regional cmab experiment even if datafile region is EU', async () => {
      const mockCmabClient = {
        fetchDecision: vi.fn().mockResolvedValue('123'),
      };

      const cmabService = new DefaultCmabService({
        cmabCache: getMockSyncCache(),
        cmabClient: mockCmabClient,
      });

      const projectConfig = mockRegionProjectConfig('EU', false);
      const userContext = mockUserContext('user123', { country: 'US' });

      const variation = await cmabService.getDecision(projectConfig, userContext, '1234', {});

      expect(variation.variationId).toBe('123');
      expect(mockCmabClient.fetchDecision).toHaveBeenCalledOnce();
      expect(getRegionArg(mockCmabClient.fetchDecision)).toBe('US');
    });

    it('should pass datafile EU region to cmabClient for a regional cmab experiment', async () => {
      const mockCmabClient = {
        fetchDecision: vi.fn().mockResolvedValue('123'),
      };

      const cmabService = new DefaultCmabService({
        cmabCache: getMockSyncCache(),
        cmabClient: mockCmabClient,
      });

      const projectConfig = mockRegionProjectConfig('EU', true);
      const userContext = mockUserContext('user123', { country: 'US', age: '25' });

      const variation = await cmabService.getDecision(projectConfig, userContext, '1234', {});

      expect(variation.variationId).toBe('123');
      expect(mockCmabClient.fetchDecision).toHaveBeenCalledOnce();
      const [ruleIdArg, userIdArg, attributesArg, cmabUuidArg, regionArg] = mockCmabClient.fetchDecision.mock.calls[0];
      expect(ruleIdArg).toBe('1234');
      expect(userIdArg).toBe('user123');
      expect(attributesArg).toEqual({ '66': 'US', '77': '25' });
      expect(cmabUuidArg).toBe(variation.cmabUuid);
      expect(regionArg).toBe('EU');
    });

    it('should pass US region to cmabClient for a regional cmab experiment when datafile has no region', async () => {
      const mockCmabClient = {
        fetchDecision: vi.fn().mockResolvedValue('123'),
      };

      const cmabService = new DefaultCmabService({
        cmabCache: getMockSyncCache(),
        cmabClient: mockCmabClient,
      });

      const datafile = getTestProjectConfig();
      delete datafile.region;
      datafile.experiments[0].regionCmab = {
        attributeIds: ['111094'],
        trafficAllocation: 5000,
      };
      const projectConfig = createProjectConfig(JSON.stringify(datafile));
      const userContext = mockUserContext('user123', { browser_type: 'chrome' });

      await cmabService.getDecision(projectConfig, userContext, '111127', {});

      expect(projectConfig.experimentIdMap['111127'].cmab?.useRegion).toBe(true);
      expect(mockCmabClient.fetchDecision).toHaveBeenCalledOnce();
      expect(mockCmabClient.fetchDecision.mock.calls[0][2]).toEqual({ '111094': 'chrome' });
      expect(getRegionArg(mockCmabClient.fetchDecision)).toBe('US');
    });

    it('should resolve the region per experiment when IGNORE_CMAB_CACHE option is provided', async () => {
      const mockCmabClient = {
        fetchDecision: vi.fn().mockResolvedValue('123'),
      };

      const cmabService = new DefaultCmabService({
        cmabCache: getMockSyncCache(),
        cmabClient: mockCmabClient,
      });

      const projectConfig = mockRegionProjectConfig('EU', true);
      setUseRegion(projectConfig, '5678', false);
      const userContext = mockUserContext('user123', { country: 'US' });
      const options = { [OptimizelyDecideOption.IGNORE_CMAB_CACHE]: true };

      await cmabService.getDecision(projectConfig, userContext, '1234', options);
      await cmabService.getDecision(projectConfig, userContext, '5678', options);

      expect(mockCmabClient.fetchDecision).toHaveBeenCalledTimes(2);
      expect(mockCmabClient.fetchDecision.mock.calls[0][0]).toBe('1234');
      expect(getRegionArg(mockCmabClient.fetchDecision, 0)).toBe('EU');
      expect(mockCmabClient.fetchDecision.mock.calls[1][0]).toBe('5678');
      expect(getRegionArg(mockCmabClient.fetchDecision, 1)).toBe('US');
    });

    describe('with DefaultCmabClient', () => {
      const getRequestUrl = async (
        datafileRegion: string | undefined,
        cmabField: 'cmab' | 'regionCmab',
        predictionEndpointTemplate?: string,
      ) => {
        const requestHandler = getMockRequestHandler();
        requestHandler.makeRequest.mockReturnValue(getMockAbortableRequest(Promise.resolve({
          statusCode: 200,
          body: JSON.stringify({ predictions: [{ variation_id: '111128' }] }),
          headers: {},
        })));

        const cmabService = new DefaultCmabService({
          cmabCache: getMockSyncCache(),
          cmabClient: new DefaultCmabClient({ requestHandler, predictionEndpointTemplate }),
        });

        const datafile = getTestProjectConfig();
        if (datafileRegion === undefined) {
          delete datafile.region;
        } else {
          datafile.region = datafileRegion;
        }
        datafile.experiments[0][cmabField] = {
          attributeIds: ['111094'],
          trafficAllocation: 5000,
        };
        const projectConfig = createProjectConfig(JSON.stringify(datafile));
        const userContext = mockUserContext('user123', { browser_type: 'chrome' });

        const decision = await cmabService.getDecision(projectConfig, userContext, '111127', {});

        expect(decision.variationId).toBe('111128');
        expect(requestHandler.makeRequest).toHaveBeenCalledOnce();
        return requestHandler.makeRequest.mock.calls[0][0];
      };

      it('should request the EU prediction endpoint for a regional cmab experiment in an EU datafile', async () => {
        expect(await getRequestUrl('EU', 'regionCmab')).toBe('https://eu.prediction.cmab.optimizely.com/predict/111127');
      });

      it('should request the US prediction endpoint for a regional cmab experiment in a datafile without region', async () => {
        expect(await getRequestUrl(undefined, 'regionCmab')).toBe('https://prediction.cmab.optimizely.com/predict/111127');
      });

      it('should request the US prediction endpoint for a non-regional cmab experiment in an EU datafile', async () => {
        expect(await getRequestUrl('EU', 'cmab')).toBe('https://prediction.cmab.optimizely.com/predict/111127');
      });

      it('should request the user supplied endpoint for a regional cmab experiment in an EU datafile', async () => {
        expect(await getRequestUrl('EU', 'regionCmab', 'https://custom.example.com/predict/%s'))
          .toBe('https://custom.example.com/predict/111127');
      });
    });
  });
});
