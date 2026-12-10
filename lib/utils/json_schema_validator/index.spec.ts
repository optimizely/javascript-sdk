/**
 * Copyright 2025-2026, Optimizely
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { describe, it, expect } from 'vitest';
import { validate } from '.';
import testData from '../../tests/test_data';
import { NO_JSON_PROVIDED, INVALID_DATAFILE } from 'error_message';

describe('validate', () => {
  it('should throw an error if the object is not valid', () => {
    expect(() => validate({})).toThrow();

    try {
      validate({});
    } catch (err) {
      expect(err.baseMessage).toBe(INVALID_DATAFILE);
    }
  });

  it('should throw an error if no json object is passed in', () => {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    expect(() => validate()).toThrow();

    try {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      validate();
    } catch (err) {
      expect(err.baseMessage).toBe(NO_JSON_PROVIDED);
    }
  });

  it('should validate specified Optimizely datafile', () => {
		expect(validate(testData.getTestProjectConfig())).toBe(true);
  });

  describe('regionCmab', () => {
    const getDatafileWithRegionCmab = (regionCmab: unknown) => {
      const datafile = testData.getTestProjectConfig();
      datafile.experiments[0].regionCmab = regionCmab;
      return datafile;
    };

    const expectInvalidDatafile = (datafile: unknown) => {
      expect(() => validate(datafile)).toThrow();
      try {
        validate(datafile);
      } catch (err) {
        expect(err.baseMessage).toBe(INVALID_DATAFILE);
      }
    };

    it('should validate a datafile with a valid regionCmab', () => {
      expect(validate(getDatafileWithRegionCmab({
        attributeIds: ['111094'],
        trafficAllocation: 5000,
      }))).toBe(true);
    });

    it('should not validate when regionCmab is missing attributeIds', () => {
      expectInvalidDatafile(getDatafileWithRegionCmab({
        trafficAllocation: 5000,
      }));
    });

    it('should not validate when regionCmab is missing trafficAllocation', () => {
      expectInvalidDatafile(getDatafileWithRegionCmab({
        attributeIds: ['111094'],
      }));
    });

    it('should not validate when regionCmab trafficAllocation is not an integer', () => {
      expectInvalidDatafile(getDatafileWithRegionCmab({
        attributeIds: ['111094'],
        trafficAllocation: 50.5,
      }));
    });

    it('should not validate when regionCmab attributeIds is not an array', () => {
      expectInvalidDatafile(getDatafileWithRegionCmab({
        attributeIds: '111094',
        trafficAllocation: 5000,
      }));
    });

    it('should not validate when regionCmab attributeIds contains non-string values', () => {
      expectInvalidDatafile(getDatafileWithRegionCmab({
        attributeIds: [111094],
        trafficAllocation: 5000,
      }));
    });

    it('should not validate when regionCmab is not an object', () => {
      expectInvalidDatafile(getDatafileWithRegionCmab('regionCmab'));
    });
  });
});
