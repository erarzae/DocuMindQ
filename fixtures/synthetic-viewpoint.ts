import type { PageText } from "@/lib/documents/citations";
import type { RawResearchIntelligence } from "@/types/research-intelligence";

import {
  explicit,
  inferred,
  makePages,
  makeRawIntelligence,
  missing,
} from "./synthetic-intelligence";

/**
 * Clearly synthetic viewpoint fixture. It is written for this repository and
 * is not derived from any published paper. It exercises explicit evidence,
 * inferred evidence, not-reported fields, referenced-study attribution,
 * method context, statistics and multi-page quotation verification.
 */

const PAGE_1 = [
  "Synthetic Viewpoint",
  "Synthetic Viewpoint on Low-Cost Water-Quality Sensors (clearly labelled test fixture)",
  "A. Example and B. Example",
  "Synthetic Institute of Environmental Measurement",
  "Low-cost optical sensors are increasingly used to estimate turbidity in rivers. Several studies report strong agreement between sensor readings and laboratory reference methods, often expressed as Pearson's correlation coefficient (RP) values above 0.8. Sensor drift and calibration choices can influence these results. However, these observations should be considered with caution.",
  "For this purpose, convolutional neural networks (CNNs) and gradient boosting models were applied to sensor datasets. Graph-based models often achieve high correlation (at the 85% level) between predicted and reference values.",
  "Rivera and colleagues [2] trained seven calibration models on two synthetic datasets. Predictive performance was quantified by calculating Pearson's correlation coefficient (RP) for predicted and reference values as well as the root mean square error (RMSE). The models were generally predictive, with RP values of above 0.7 and maximally about 0.9. Importantly, models based only on temperature or turbidity channels were more accurate than the joint interaction model, with the turbidity-only model performing best.",
  "CNN calibration models trained only on temperature channels can approach the accuracy of models trained on full spectra [4-6]. Taken together, these findings indicate that CNN and gradient boosting models might primarily memorize training data information from site-specific patterns.",
  "Different training and test data partitions can significantly influence model performance [3].",
  "The authors acknowledge that the number of high-quality reference measurements is limited and that the composition of the synthetic benchmark is biased towards clear-water samples.",
].join(" ");

const PAGE_2 = [
  "Synthetic Viewpoint 2",
  "Fig. 1. Synthetic calibration workflow. Channel representations of sensors. For further details, see Rivera et al. [2]. The figure was reprinted with permission from a synthetic source.",
].join(" ");

const PAGE_3 = [
  "Synthetic Viewpoint 3",
  "The turbidity predictions were mostly driven by memorizing patterns from training data, with seasonal similarity relationships playing a major role.",
  "The authors also showed that increasing the complexity of interaction graphs by including more channels over longer distances further increased the prediction accuracy of the joint model.",
  "These findings conclusively demonstrated that turbidity predictions using the joint model did not depend on learning specific channel interactions, let alone the underlying sensor physics.",
  "Like others before, the authors also emphasized that the current sparsity of high-quality and diverse field data represents a major limitation for the further development of sensor models.",
  "For water-quality monitoring, insights provided by careful studies like the one by Rivera and colleagues are of fundamental relevance, putting putative methodological advances into scientific perspective, raising awareness of potential over-interpretation, and balancing expectations.",
  "Moreover, investigations demonstrating limitations of current approaches and potential caveats or misinterpretation of results are as important for the further development of the field as methodological breakthroughs.",
  "Further field validation is needed.",
].join(" ");

export const syntheticViewpointPages: PageText[] = makePages(
  PAGE_1,
  PAGE_2,
  PAGE_3,
);

export const syntheticViewpointIntelligence: RawResearchIntelligence =
  makeRawIntelligence({
    documentType: {
      type: "viewpoint",
      basis: "explicit",
      page: 1,
      quote: "Synthetic Viewpoint",
      rationale:
        "The document is labelled as a synthetic viewpoint and offers critical commentary rather than reporting a new experiment.",
    },
    title: explicit(
      "Synthetic Viewpoint on Low-Cost Water-Quality Sensors",
      1,
      "Synthetic Viewpoint on Low-Cost Water-Quality Sensors",
    ),
    abstract: missing(),
    researchObjectives: [
      explicit(
        "Discuss low-cost optical sensor calibration for turbidity estimation.",
        1,
        "estimate turbidity in rivers",
      ),
      explicit(
        "Critically assess whether calibration models learn specific channel interactions or memorise site-specific patterns.",
        1,
        "should be considered with caution",
      ),
    ],
    researchQuestions: [
      inferred(
        "Whether calibration models learn specific channel interactions or mainly capture site-specific patterns.",
        { methodContext: "CNN/gradient boosting" },
      ),
    ],
    hypotheses: [missing()],
    methodology: [
      explicit(
        "Critical discussion of recent sensor calibration studies and their graph representations.",
        1,
        "Sensor drift and calibration choices",
      ),
    ],
    studyDesign: [
      inferred(
        "Viewpoint/commentary; no original experimental design was reported.",
      ),
    ],
    materialsAndMethods: [missing()],
    sampleSizeAndPopulation: [missing()],
    keyFindings: [
      explicit(
        "The Rivera models were predictive, with RP above 0.7 and at most about 0.9.",
        1,
        "RP values of above 0.7 and maximally about 0.9",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      explicit(
        "Channel-only models outperformed the joint interaction model.",
        1,
        "models based only on temperature or turbidity channels were more accurate than the joint interaction model",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "channel-only models",
        },
      ),
      explicit(
        "The turbidity-only model performed best.",
        1,
        "the turbidity-only model performing best",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      explicit(
        "CNN models trained on one channel approached the accuracy of full-spectrum models.",
        1,
        "CNN calibration models trained only on temperature channels can approach the accuracy of models trained on full spectra",
        {
          attribution: "referenced_study",
          attributedTo: "refs [4-6]",
          methodContext: "CNN",
        },
      ),
      explicit(
        "The author suggests CNN and boosting models may primarily memorise site-specific training data.",
        1,
        "CNN and gradient boosting models might primarily memorize training data information from site-specific patterns",
        { methodContext: "CNN/gradient boosting" },
      ),
    ],
    numericalResults: [
      explicit(
        "Sensor models often reached about 85% correlation with reference measurements.",
        1,
        "high correlation (at the 85% level)",
        {
          attribution: "background",
          methodContext: "sensor models",
        },
      ),
      explicit(
        "The referenced study trained seven calibration models.",
        1,
        "trained seven calibration models",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      explicit(
        "The referenced study reported RP values above 0.7 and at most about 0.9.",
        1,
        "RP values of above 0.7 and maximally about 0.9",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      missing(),
    ],
    statisticalMethodsAndResults: [
      explicit(
        "Pearson correlation (RP) was used for predicted versus reference values.",
        1,
        "Pearson's correlation coefficient (RP)",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      explicit(
        "RMSE was used to quantify predictive performance.",
        1,
        "root mean square error (RMSE)",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      explicit(
        "Different training/test partitions can materially change measured model performance.",
        1,
        "different training and test data partitions can significantly influence model performance",
        {
          attribution: "referenced_study",
          attributedTo: "ref [3]",
        },
      ),
      inferred(
        "No numeric RMSE value is reported in the viewpoint; only the RMSE metric is described.",
        { methodContext: "gradient boosting" },
      ),
    ],
    authorsConclusions: [
      explicit(
        "The Rivera findings indicated that turbidity prediction did not depend on learning specific channel interactions.",
        3,
        "turbidity predictions using the joint model did not depend on learning specific channel interactions",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      explicit(
        "Careful studies of this kind are fundamental for sensor development.",
        3,
        "insights provided by careful studies like the one by Rivera and colleagues are of fundamental relevance",
      ),
      explicit(
        "The author values work that puts methodological claims into perspective.",
        3,
        "putting putative methodological advances into scientific perspective",
      ),
    ],
    acknowledgedLimitations: [
      explicit(
        "High-quality reference measurements are limited.",
        1,
        "the number of high-quality reference measurements is limited",
      ),
      explicit(
        "The synthetic benchmark is biased toward clear-water samples.",
        1,
        "the composition of the synthetic benchmark is biased towards clear-water samples",
      ),
      explicit(
        "The referenced authors emphasised the scarcity of diverse field data.",
        3,
        "the current sparsity of high-quality and diverse field data represents a major limitation",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      inferred("The viewpoint does not discuss deployment costs."),
    ],
    futureResearchRecommendations: [
      explicit(
        "Further field validation is needed.",
        3,
        "Further field validation is needed",
        {
          attribution: "referenced_study",
          attributedTo: "Rivera et al. [2]",
          methodContext: "gradient boosting",
        },
      ),
      explicit(
        "Continue research that exposes limitations and misinterpretation.",
        3,
        "investigations demonstrating limitations of current approaches",
      ),
    ],
  });
