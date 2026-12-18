import type { StreamStage } from "@/lib/api/stream-types";

/** Plain-language names for the pipeline stages. */
export const STAGE_LABEL: Record<StreamStage, string> = {
  retrieving: "Searching the data room",
  screening: "Screening the passages",
  answering: "Writing the answer",
  checking_conflicts: "Checking sources for conflicts",
};

/** Short names for the step list. */
export const STAGE_SHORT: Record<StreamStage, string> = {
  retrieving: "Search",
  screening: "Screen",
  answering: "Write",
  checking_conflicts: "Check",
};
