"use client";

import dynamic from "next/dynamic";

// Rendered on the server: loading it late made the page jump on a fast scroll.
export const GadgetReviewsSliderLoader = dynamic(
  () =>
    import("@/components/gadget/gadget-reviews-slider").then(
      (module) => module.GadgetReviewsSlider,
    ),
  { loading: () => null },
);
