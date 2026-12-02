// scripts/test-helpers/health-yb.js — what a sandbox needs to run the REAL
// Your brain › Health render (B-4 … B-8, 2026-12-02).
//
// Suites that lift `renderHealthPanel` out of views/domains.js by brace-matching
// and run it with `new Function` now reach `renderYourBrainHealth` and its
// helpers. They lift these names too (YB_FNS / YB_CONSTS) and inject YB_DEPS —
// the REAL modules (views/domain/health-{model,page}.js and the kit parts they
// use), never stubs, so what those suites assert about the panel is about the
// shipped one.

import * as MODEL from '../../src/public/next/views/domain/health-model.js';
import * as PAGE from '../../src/public/next/views/domain/health-page.js';
import { marker } from '../../src/public/next/shared/status.js';
import { infoTip } from '../../src/public/next/shared/button.js';

/** The view functions the new render calls, beyond the ones a suite already lifts. */
export const YB_FNS = Object.freeze(['renderYourBrainHealth', 'renderCompareRowV2', 'healthChoiceInputs', 'healthPaidButton',
  'healthReviewButton', 'lastTimeHtml', 'stateAttrs', 'healthRescanButton']);

/** Its module consts. */
export const YB_CONSTS = Object.freeze(['PRO_CLEAR_FREE', 'PRO_CLEAR_CHOICE']);

/** The real modules, by the names domains.js imports them under. */
export const YB_DEPS = Object.freeze(Object.assign({}, MODEL, PAGE, { marker, infoTip, isPro: () => false }));
