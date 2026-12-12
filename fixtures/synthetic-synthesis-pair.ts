import {
  explicit,
  makePages,
  makeRawIntelligence,
} from "./synthetic-intelligence";

/**
 * Clearly synthetic documents used by the synthesis planner tests.
 *
 * A and B report the same method and metric with opposing directions.
 * C reports the same metric with a different method context.
 * D reports a different metric entirely.
 */
export const synthesisPair = {
  a: {
    raw: makeRawIntelligence({
      title: explicit(
        "Synthetic synthesis document A",
        1,
        "Synthetic synthesis document A",
      ),
      keyFindings: [
        explicit(
          "The MPNN model showed increased RP compared with the baseline.",
          1,
          "MPNN model showed increased RP",
          { methodContext: "MPNN" },
        ),
      ],
    }),
    pages: makePages(
      "Synthetic synthesis document A (clearly labelled test fixture). The MPNN model showed increased RP compared with the baseline.",
    ),
  },
  b: {
    raw: makeRawIntelligence({
      title: explicit(
        "Synthetic synthesis document B",
        1,
        "Synthetic synthesis document B",
      ),
      keyFindings: [
        explicit(
          "The MPNN model showed decreased RP compared with the baseline.",
          1,
          "MPNN model showed decreased RP",
          { methodContext: "MPNN" },
        ),
      ],
    }),
    pages: makePages(
      "Synthetic synthesis document B (clearly labelled test fixture). The MPNN model showed decreased RP compared with the baseline.",
    ),
  },
  c: {
    raw: makeRawIntelligence({
      title: explicit(
        "Synthetic synthesis document C",
        1,
        "Synthetic synthesis document C",
      ),
      keyFindings: [
        explicit(
          "The CNN model showed increased RP compared with the baseline.",
          1,
          "CNN model showed increased RP",
          { methodContext: "CNN" },
        ),
      ],
    }),
    pages: makePages(
      "Synthetic synthesis document C (clearly labelled test fixture). The CNN model showed increased RP compared with the baseline.",
    ),
  },
  d: {
    raw: makeRawIntelligence({
      title: explicit(
        "Synthetic synthesis document D",
        1,
        "Synthetic synthesis document D",
      ),
      keyFindings: [
        explicit(
          "The graph model reached an AUC of 0.81.",
          1,
          "graph model reached an AUC of 0.81",
          { methodContext: "Graph" },
        ),
      ],
    }),
    pages: makePages(
      "Synthetic synthesis document D (clearly labelled test fixture). The graph model reached an AUC of 0.81.",
    ),
  },
};
