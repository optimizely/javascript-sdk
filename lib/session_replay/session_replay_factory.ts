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
import { Maybe } from '../utils/type';
import { SessionReplayManager } from './session_replay';
import { Platform } from '../platform_support';

const sessionReplaySymbol: unique symbol = Symbol();

export type OpaqueSessionReplay = {
  [sessionReplaySymbol]: unknown;
};

export const extractSessionReplay = (opaqueSessionReplay: unknown): Maybe<SessionReplayManager> => {
  if (!opaqueSessionReplay || typeof opaqueSessionReplay !== 'object') {
    return undefined;
  }

  return (opaqueSessionReplay as OpaqueSessionReplay)[sessionReplaySymbol] as Maybe<SessionReplayManager>;
};

export const wrapSessionReplay = (sessionReplay: Maybe<SessionReplayManager>): OpaqueSessionReplay => {
  return {
    [sessionReplaySymbol]: sessionReplay,
  };
};

export const __platforms: Platform[] = ['__universal__'];
