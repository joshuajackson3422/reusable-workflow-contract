import path from "node:path";
import type {
  ContractResult,
  Finding,
  LocalWorkflowCall,
} from "./types.js";
import {
  extractLocalCalls,
  fileExists,
  listWorkflowFiles,
  loadReusableContract,
  readYamlFile,
  resolveLocalUses,
  toPosixRelative,
} from "./workflows.js";

export interface CheckOptions {
  /** When true (default), unknown with: keys are errors. */
  failOnUnknown?: boolean;
}

/**
 * Validate every same-repo reusable workflow call (uses: ./...) under root.
 * Missing required inputs and unknown with: keys produce findings (exit 1).
 */
export function checkDirectory(
  root: string,
  options: CheckOptions = {},
): ContractResult {
  const failOnUnknown = options.failOnUnknown !== false;
  const rootAbs = path.resolve(root);
  const findings: Finding[] = [];
  const callers: LocalWorkflowCall[] = [];
  let checkedCalls = 0;

  const workflowFiles = listWorkflowFiles(rootAbs);
  const contractCache = new Map<string, ReturnType<typeof loadReusableContract>>();

  for (const callerFile of workflowFiles) {
    let doc: unknown;
    try {
      doc = readYamlFile(callerFile);
    } catch (err) {
      findings.push({
        code: "invalid-uses",
        message: `Failed to parse workflow YAML: ${err instanceof Error ? err.message : String(err)}`,
        callerFile: toPosixRelative(rootAbs, callerFile),
        callerJob: "(parse)",
        calledRef: "",
      });
      continue;
    }

    const localCalls = extractLocalCalls(doc);
    for (const call of localCalls) {
      const callerRelative = toPosixRelative(rootAbs, callerFile);
      const localCall: LocalWorkflowCall = {
        callerFile,
        callerRelative,
        jobId: call.jobId,
        uses: call.uses,
        withKeys: call.withKeys,
      };
      callers.push(localCall);
      checkedCalls += 1;

      const resolved = resolveLocalUses(rootAbs, call.uses);
      if (!resolved) {
        findings.push({
          code: "invalid-uses",
          message: `Local uses path escapes repository root: ${call.uses}`,
          callerFile: callerRelative,
          callerJob: call.jobId,
          calledRef: call.uses,
        });
        continue;
      }

      if (!fileExists(resolved)) {
        findings.push({
          code: "missing-workflow",
          message: `Called workflow not found: ${call.uses}`,
          callerFile: callerRelative,
          callerJob: call.jobId,
          calledRef: call.uses,
          calledFile: toPosixRelative(rootAbs, resolved),
        });
        continue;
      }

      const cacheKey = path.resolve(resolved);
      let contract = contractCache.get(cacheKey);
      if (contract === undefined) {
        try {
          contract = loadReusableContract(rootAbs, resolved);
        } catch (err) {
          findings.push({
            code: "invalid-uses",
            message: `Failed to parse called workflow: ${err instanceof Error ? err.message : String(err)}`,
            callerFile: callerRelative,
            callerJob: call.jobId,
            calledRef: call.uses,
            calledFile: toPosixRelative(rootAbs, resolved),
          });
          continue;
        }
        contractCache.set(cacheKey, contract);
      }

      if (contract === null) {
        findings.push({
          code: "not-reusable",
          message: `Target is not a reusable workflow (missing on.workflow_call): ${call.uses}`,
          callerFile: callerRelative,
          callerJob: call.jobId,
          calledRef: call.uses,
          calledFile: toPosixRelative(rootAbs, resolved),
        });
        continue;
      }

      const provided = new Set(call.withKeys);

      for (const [name, input] of contract.inputs) {
        if (input.required && !input.hasDefault && !provided.has(name)) {
          findings.push({
            code: "missing-input",
            message: `Missing required input "${name}" for ${call.uses}`,
            callerFile: callerRelative,
            callerJob: call.jobId,
            calledRef: call.uses,
            calledFile: contract.relativePath,
            inputName: name,
          });
        }
      }

      if (failOnUnknown) {
        for (const key of call.withKeys) {
          if (!contract.inputs.has(key)) {
            findings.push({
              code: "unknown-input",
              message: `Unknown input "${key}" passed to ${call.uses}`,
              callerFile: callerRelative,
              callerJob: call.jobId,
              calledRef: call.uses,
              calledFile: contract.relativePath,
              inputName: key,
            });
          }
        }
      }
    }
  }

  findings.sort((a, b) => {
    const left = `${a.callerFile}:${a.callerJob}:${a.code}:${a.inputName ?? ""}`;
    const right = `${b.callerFile}:${b.callerJob}:${b.code}:${b.inputName ?? ""}`;
    return left.localeCompare(right);
  });

  return {
    root: rootAbs,
    callers,
    findings,
    checkedCalls,
  };
}
