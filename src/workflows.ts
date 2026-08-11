import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import type { ReusableWorkflowContract, WorkflowCallInput } from "./types.js";

const WORKFLOW_EXT = /\.ya?ml$/i;

/** Return absolute paths of workflow YAML files under root/.github/workflows. */
export function listWorkflowFiles(root: string): string[] {
  const dir = path.join(root, ".github", "workflows");
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    return [];
  }
  return fs
    .readdirSync(dir)
    .filter((name) => WORKFLOW_EXT.test(name))
    .map((name) => path.join(dir, name))
    .sort((a, b) => a.localeCompare(b));
}

export function readYamlFile(filePath: string): unknown {
  const text = fs.readFileSync(filePath, "utf8");
  return YAML.parse(text);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parse on.workflow_call.inputs from a reusable workflow document.
 * Returns null when the workflow is not a workflow_call reusable workflow.
 */
export function parseWorkflowCallInputs(
  doc: unknown,
): Map<string, WorkflowCallInput> | null {
  if (!isRecord(doc)) {
    return null;
  }
  const on = doc.on ?? doc["true"];
  if (!isRecord(on) && on !== "workflow_call") {
    return null;
  }

  let workflowCall: unknown;
  if (on === "workflow_call") {
    workflowCall = {};
  } else if (isRecord(on)) {
    if (!Object.prototype.hasOwnProperty.call(on, "workflow_call")) {
      return null;
    }
    workflowCall = on.workflow_call;
  } else {
    return null;
  }

  const inputs = new Map<string, WorkflowCallInput>();
  if (workflowCall === null || workflowCall === undefined) {
    return inputs;
  }
  if (!isRecord(workflowCall)) {
    return inputs;
  }

  const rawInputs = workflowCall.inputs;
  if (rawInputs === null || rawInputs === undefined) {
    return inputs;
  }
  if (!isRecord(rawInputs)) {
    return inputs;
  }

  for (const [name, spec] of Object.entries(rawInputs)) {
    if (!isRecord(spec)) {
      inputs.set(name, {
        name,
        required: false,
        hasDefault: false,
      });
      continue;
    }
    const required = spec.required === true;
    const hasDefault = Object.prototype.hasOwnProperty.call(spec, "default");
    const type = typeof spec.type === "string" ? spec.type : undefined;
    inputs.set(name, { name, required, hasDefault, type });
  }

  return inputs;
}

/** Load a reusable workflow contract from disk. */
export function loadReusableContract(
  root: string,
  absolutePath: string,
): ReusableWorkflowContract | null {
  const doc = readYamlFile(absolutePath);
  const inputs = parseWorkflowCallInputs(doc);
  if (inputs === null) {
    return null;
  }
  return {
    filePath: absolutePath,
    relativePath: toPosixRelative(root, absolutePath),
    inputs,
  };
}

/** True when uses is a same-repo local path (./... or .\\...). */
export function isLocalUses(uses: string): boolean {
  const trimmed = uses.trim();
  return trimmed.startsWith("./") || trimmed.startsWith(".\\");
}

/**
 * Resolve a local uses: path against the repository root.
 * GitHub resolves ./.github/workflows/foo.yml from the repo root.
 */
export function resolveLocalUses(
  root: string,
  uses: string,
): string | null {
  if (!isLocalUses(uses)) {
    return null;
  }
  const normalized = uses.replace(/\\/g, "/").replace(/^\.\//, "");
  const absolute = path.resolve(root, ...normalized.split("/"));
  const rootResolved = path.resolve(root);
  const rel = path.relative(rootResolved, absolute);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return null;
  }
  return absolute;
}

export function toPosixRelative(root: string, absolutePath: string): string {
  return path.relative(root, absolutePath).split(path.sep).join("/");
}

/**
 * Extract local reusable-workflow calls from a caller workflow document.
 * Only jobs with uses: ./... are considered (same-repo v0.1).
 */
export function extractLocalCalls(doc: unknown): Array<{
  jobId: string;
  uses: string;
  withKeys: string[];
}> {
  if (!isRecord(doc)) {
    return [];
  }
  const jobs = doc.jobs;
  if (!isRecord(jobs)) {
    return [];
  }

  const calls: Array<{ jobId: string; uses: string; withKeys: string[] }> = [];

  for (const [jobId, job] of Object.entries(jobs)) {
    if (!isRecord(job)) {
      continue;
    }
    const uses = job.uses;
    if (typeof uses !== "string" || !isLocalUses(uses)) {
      continue;
    }

    const withKeys: string[] = [];
    const withBlock = job.with;
    if (isRecord(withBlock)) {
      withKeys.push(...Object.keys(withBlock));
    }

    calls.push({ jobId, uses, withKeys });
  }

  return calls;
}

export function fileExists(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}
