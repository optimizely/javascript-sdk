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
import { Platform } from '../platform_support';

/**
 * The SDK core's view of the optional session replay module.
 *
 * Core asks for extra attributes when it builds an impression or conversion event, and tells the
 * module when a user context is created. What the attributes mean and how the user ID reaches the
 * recorder are up to the module.
 */
export interface SessionReplayManager {
  /**
   * Attributes to add to an event. Called synchronously while the event is built, never at send
   * time, so a retried event keeps the values it was built with.
   */
  getEventAttributes(): UserAttributes | undefined;

  /**
   * Called when a user context is created, with its resolved user ID.
   */
  identifyUser(userId: string): void;
}

export const __platforms: Platform[] = ['__universal__'];
