<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\PageBuilder\Renderer;

class Slider extends AbstractRenderer implements RendererInterface
{
    public function getContentType(): string
    {
        return 'slider';
    }

    /**
     * @param \DOMElement $element
     * @return string
     */
    public function render(\DOMElement $element): string
    {
        try {
            // A stored slider has no title to name it: a group, because several
            // `region` landmarks without a name cannot be told apart.
            $attrs = $this->renderAttributes($this->preserveAttributes($element) + [
                'role' => 'group',
                'prev-label' => (string) __('Previous'),
                'next-label' => (string) __('Next'),
                'dot-label' => (string) __('Go to slide'),
                'roledescription-label' => (string) __('carousel'),
                'slide-label' => (string) __('%1 of %2'),
                'pause-label' => (string) __('Stop automatic slide show'),
                'play-label' => (string) __('Start automatic slide show'),
            ]);
            $xpath = new \DOMXPath($element->ownerDocument);
            $slides = $xpath->query('.//*[@data-content-type="slide"]', $element);

            $inner = '';

            if ($slides !== false) {
                /** @var \DOMElement $slide */
                foreach ($slides as $slide) {
                    $slideAttrs = $this->renderAttributes($this->preserveAttributes($slide));
                    $slideInner = $this->renderInnerHtml($slide);
                    $inner .= '<hyperion-slide' . $slideAttrs . '>' . $slideInner . '</hyperion-slide>';
                }
            }

            return '<hyperion-slider' . $attrs . '>' . $inner . '</hyperion-slider>';
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion PageBuilder Slider renderer failed: ' . $e->getMessage());
            return $element->ownerDocument->saveHTML($element);
        }
    }
}
