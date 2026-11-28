// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { css } from 'lit';

/**
 * Reduced motion for a shadow root. The document's `_motion.css` never
 * reaches a shadow tree, so every shadow component lists this fragment LAST
 * in its `static styles` (`static styles = [css`...`, reducedMotion]`): the
 * `!important` declarations win over any transition shorthand of the sheet,
 * whatever its specificity (an open-state rule such as
 * `:host([open]) [part="panel"]` included). The near-zero duration, rather
 * than `none`, keeps `transitionend` and `animationend` firing.
 *
 * Slotted light children are not matched by `*` here; they belong to the
 * document and take the rule of `_motion.css`.
 */
export const reducedMotion = css`
    @media (prefers-reduced-motion: reduce) {
        *, ::before, ::after {
            transition-duration: 0.01ms !important;
            transition-delay: 0s !important;
            animation-duration: 0.01ms !important;
            animation-delay: 0s !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
        }
    }
`;
