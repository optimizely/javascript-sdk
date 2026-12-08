/**
 * Copyright 2026, Optimizely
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

// Stand-in for image-size, swapped in through "overrides" in ../../package.json.
// Metro 0.80 requires image-size@^1.0.2 (which has high-severity DoS advisories
// fixed only in image-size 2.x, whose API is breaking and incompatible with
// Metro 0.80's `require('image-size')(buffer)` call). This fixture only bundles
// JS modules and never processes image assets, so the stub exports a callable
// function (matching Metro's top-level require) that throws if ever invoked.
module.exports = function getImageSize() {
  throw new Error(
    'image-size is stubbed out in tests/react-native-metro/fixtures/rn-0.73 ' +
    '(Metro 0.80 requires vulnerable image-size@1.x and is incompatible with 2.x). ' +
    'This fixture only bundles JS modules and does not support image assets.'
  );
};
