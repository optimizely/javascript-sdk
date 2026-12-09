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
import { OpaqueSessionReplay, wrapSessionReplay } from './session_replay_factory';
import { Platform } from '../platform_support';

/**
 * Session replay is browser only. This version adds no attributes and forwards nothing, so code
 * shared between server and browser can pass it to createInstance unchanged.
 */
export const createSessionReplay = (): OpaqueSessionReplay => {
  return wrapSessionReplay(undefined);
};

export const __platforms: Platform[] = ['__universal__'];
