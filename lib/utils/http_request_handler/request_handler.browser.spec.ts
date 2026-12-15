/**
 * Copyright 2022, 2024, Optimizely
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

import { describe, beforeEach, afterEach, it, expect, vi } from 'vitest';

import { BrowserRequestHandler } from './request_handler.browser';
import { getMockLogger } from '../../tests/mock/mock_logger';

describe('BrowserRequestHandler', () => {
  const host = 'https://endpoint.example.com/api/query';
  const body = '{"foo":"bar"}';
  const dateString = 'Fri, 08 Mar 2019 18:57:18 GMT';

  describe('makeRequest', () => {
    let xhrs: FakeXHR[];
    let onCreate: (request: FakeXHR) => void;
    let browserRequestHandler: BrowserRequestHandler;

    class FakeXHR {
      static readonly DONE = 4;

      url = '';
      method = '';
      requestHeaders: Record<string, string> = {};
      responseHeaders: Record<string, string> = {};
      readyState = 0;
      status = 0;
      responseText = '';
      timeout = 0;
      onreadystatechange: (() => void) | null = null;
      ontimeout: (() => void) | null = null;

      constructor() {
        onCreate(this);
      }

      open(method: string, url: string): void {
        this.method = method;
        this.url = url;
      }

      setRequestHeader(name: string, value: string): void {
        this.requestHeaders[name] = value;
      }

      getAllResponseHeaders(): string {
        return Object.entries(this.responseHeaders)
          .map(([name, value]) => `${name}: ${value}`)
          .join('\r\n');
      }

      send(): void {
        // Response is driven explicitly via respond() or error() in each test.
      }

      abort(): void {
        this.readyState = FakeXHR.DONE;
        this.status = 0;
      }

      respond(status: number, headers: Record<string, string>, responseBody: string): void {
        this.status = status;
        this.responseHeaders = headers;
        this.readyState = 2; // HEADERS_RECEIVED
        this.onreadystatechange?.();
        this.responseText = responseBody;
        this.readyState = FakeXHR.DONE;
        this.onreadystatechange?.();
      }

      error(): void {
        this.status = 0;
        this.readyState = FakeXHR.DONE;
        this.onreadystatechange?.();
      }
    }

    beforeEach(() => {
      xhrs = [];
      onCreate = (request): void => {
        xhrs.push(request);
      };
      vi.stubGlobal('XMLHttpRequest', FakeXHR);
      browserRequestHandler = new BrowserRequestHandler({ logger: getMockLogger() });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('should make a GET request to the argument URL', async () => {
      const request = browserRequestHandler.makeRequest(host, {}, 'get');

      expect(xhrs.length).toBe(1);
      const xhr = xhrs[0];
      const { url, method } = xhr;
      expect({ url, method }).toEqual({
        url: host,
        method: 'get',
      });
      xhr.respond(200, {}, body);

      const response = await request.responsePromise;

      expect(response.body).toEqual(body);
    });

    it('should return a 200 response', async () => {
      const request = browserRequestHandler.makeRequest(host, {}, 'get');

      const xhr = xhrs[0];
      xhr.respond(200, {}, body);

      const response = await request.responsePromise;
      expect(response).toEqual({
        statusCode: 200,
        headers: {},
        body,
      });
    });

    it('should return a 404 response', async () => {
      const request = browserRequestHandler.makeRequest(host, {}, 'get');

      const xhr = xhrs[0];
      xhr.respond(404, {}, '');

      const response = await request.responsePromise;
      expect(response).toEqual({
        statusCode: 404,
        headers: {},
        body: '',
      });
    });

    it('should include headers from the headers argument in the request', async () => {
      const request = browserRequestHandler.makeRequest(host, {
        'if-modified-since': dateString,
      }, 'get');

      expect(xhrs.length).toBe(1);
      expect(xhrs[0].requestHeaders['if-modified-since']).toBe(dateString);

      xhrs[0].respond(404, {}, '');

      await request.responsePromise;
    });

    it('should include headers from the response in the eventual response in the return value', async () => {
      const request = browserRequestHandler.makeRequest(host, {}, 'get');
      const xhr = xhrs[0];
      xhr.respond(
        200,
        {
          'content-type': 'application/json',
          'last-modified': dateString,
        },
        body,
      );

      const response = await request.responsePromise;

      expect(response).toEqual({
        statusCode: 200,
        body,
        headers: {
          'content-type': 'application/json',
          'last-modified': dateString,
        },
      });
    });

    it('should return a rejected promise when there is a request error', async () => {
      const request = browserRequestHandler.makeRequest(host, {}, 'get');
      xhrs[0].error();

      await expect(request.responsePromise).rejects.toThrow();
    });

    it('should set a timeout on the request object', () => {
      const timeout = 60000;
      const onCreateMock = vi.fn();
      onCreate = onCreateMock;

      new BrowserRequestHandler({ logger: getMockLogger(), timeout }).makeRequest(host, {}, 'get');

      expect(onCreateMock).toBeCalledTimes(1);
      expect(onCreateMock.mock.calls[0][0].timeout).toBe(timeout);
    });
  });
});
