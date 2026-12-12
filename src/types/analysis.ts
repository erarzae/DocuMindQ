export type RawEvidenceItem = {
  text: string;
  page: number;
  quote: string;
};

export type VerifiedEvidenceItem = {
  text: string;
  quote: string;
  verified: boolean;
  verifiedPage: number | null;
};

export type RawSopAnalysis = {
  isSop: boolean;
  materials: RawEvidenceItem[];
  equipment: RawEvidenceItem[];
  procedureSteps: RawEvidenceItem[];
  precautions: RawEvidenceItem[];
  acceptanceCriteria: RawEvidenceItem[];
};

export type SopAnalysis = {
  isSop: boolean;
  materials: VerifiedEvidenceItem[];
  equipment: VerifiedEvidenceItem[];
  procedureSteps: VerifiedEvidenceItem[];
  precautions: VerifiedEvidenceItem[];
  acceptanceCriteria: VerifiedEvidenceItem[];
};

export type RawDocumentAnalysis = {
  title: string;
  authors: string[];
  abstract: string;
  researchObjectives: RawEvidenceItem[];
  methodology: RawEvidenceItem[];
  keyFindings: RawEvidenceItem[];
  limitations: RawEvidenceItem[];
  conclusion: RawEvidenceItem[];
  sop: RawSopAnalysis;
};

export type DocumentAnalysis = {
  title: string;
  authors: string[];
  abstract: string;
  researchObjectives: VerifiedEvidenceItem[];
  methodology: VerifiedEvidenceItem[];
  keyFindings: VerifiedEvidenceItem[];
  limitations: VerifiedEvidenceItem[];
  conclusion: VerifiedEvidenceItem[];
  sop: SopAnalysis;
  meta: {
    model: string;
    analyzedAt: string;
    pageCount: number;
    unverifiedCount: number;
  };
};

export type AnalysisStatus = "processing" | "completed" | "error";

export type DocumentAnalysisRecord = {
  id: string;
  document_id: string;
  status: AnalysisStatus;
  analysis: DocumentAnalysis | null;
  error_message: string | null;
  model: string;
  created_at: string;
  updated_at: string;
};
