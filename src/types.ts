/** Shared types for reusable-workflow-contract. */

export type FindingCode =
  | "missing-input"
  | "unknown-input"
  | "missing-workflow"
  | "not-reusable"
  | "invalid-uses";

export interface Finding {
  code: FindingCode;
  message: string;
  callerFile: string;
  callerJob: string;
  calledRef: string;
  calledFile?: string;
  inputName?: string;
}

export interface WorkflowCallInput {
  name: string;
  required: boolean;
  hasDefault: boolean;
  type?: string;
}

export interface ReusableWorkflowContract {
  filePath: string;
  relativePath: string;
  inputs: Map<string, WorkflowCallInput>;
}

export interface LocalWorkflowCall {
  callerFile: string;
  callerRelative: string;
  jobId: string;
  uses: string;
  withKeys: string[];
  line?: number;
}

export interface ContractResult {
  root: string;
  callers: LocalWorkflowCall[];
  findings: Finding[];
  checkedCalls: number;
}
