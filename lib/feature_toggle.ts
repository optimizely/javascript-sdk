/**
 * Copyright 2025, Optimizely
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

/* eslint-disable @typescript-eslint/explicit-module-boundary-types */

/**
 * This module contains feature flags that control the availability of features under development.
 * Each flag represents a feature that is not yet ready for production release. These flags
 * serve multiple purposes in our development workflow:
 * 
 * When a new feature is in development, it can be safely merged into the main branch
 * while remaining disabled in production. This allows continuous integration without
 * affecting the stability of production releases. The feature code will be automatically
 * removed in production builds through tree-shaking when the flag is disabled.
 * 
 * During development and testing, these flags can be easily mocked to enable/disable
 * specific features. Once a feature is complete and ready for release, its corresponding
 * flag and all associated checks can be removed from the codebase.
 */

// Flags are plain constants, not functions: the bundler (rolldown) inlines an imported constant,
// so code behind `if (flag)` is removed when the flag is false. It doesn't inline function calls.
// In tests, mock a flag with a fixed value per spec file, and put the on and off cases in separate
// files. The browser test harness reads a mocked export once, when the module loads, so switching
// a flag inside one file (for example through a getter) doesn't work there:
//   vi.mock('./feature_toggle', () => ({ wipFeat: true }));

// example feature flag definition
// export const wipFeat = false as const;

// Session replay (beta): stamps the tab ID on impression and conversion events and forwards
// the user ID to the session replay recorder. Off in regular releases; the beta build turns it on.
export const sessionReplay = false as const;


import { Platform } from './platform_support';

export type IfActive<T extends boolean, Y, N = unknown> = T extends true ? Y : N;

export const __platforms: Platform[] = ['__universal__'];
