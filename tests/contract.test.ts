import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkDirectory } from "../src/contract.js";
import {
  isLocalUses,
  parseWorkflowCallInputs,
  resolveLocalUses,
} from "../src/workflows.js";

const PACKAGE_ROOT = path.resolve(import.meta.dirname, "..");
const CLEAN = path.join(PACKAGE_ROOT, "fixtures", "clean");
const VIOLATING = path.join(PACKAGE_ROOT, "fixtures", "violating");
const MISSING = path.join(PACKAGE_ROOT, "fixtures", "missing-required");

describe("parseWorkflowCallInputs", () => {
  it("parses required/optional inputs from workflow_call", () => {
    const inputs = parseWorkflowCallInputs({
      on: {
        workflow_call: {
          inputs: {
            environment: { required: true, type: "string" },
            region: { required: false, type: "string", default: "us-east-1" },
          },
        },
      },
    });
    expect(inputs).not.toBeNull();
    expect(inputs!.get("environment")).toMatchObject({
      required: true,
      hasDefault: false,
    });
    expect(inputs!.get("region")).toMatchObject({
      required: false,
      hasDefault: true,
    });
  });

  it("returns null when workflow_call is absent", () => {
    expect(parseWorkflowCallInputs({ on: { push: null } })).toBeNull();
  });
});

describe("local uses resolution", () => {
  it("detects same-repo uses paths", () => {
    expect(isLocalUses("./.github/workflows/reusable.yml")).toBe(true);
    expect(isLocalUses(".\\.github\\workflows\\reusable.yml")).toBe(true);
    expect(isLocalUses("org/repo/.github/workflows/x.yml@v1")).toBe(false);
  });

  it("resolves uses against repository root", () => {
    const resolved = resolveLocalUses(
      CLEAN,
      "./.github/workflows/reusable-deploy.yml",
    );
    expect(resolved).toBe(
      path.resolve(CLEAN, ".github", "workflows", "reusable-deploy.yml"),
    );
  });
});

describe("checkDirectory", () => {
  it("passes clean fixture with matching with: keys", () => {
    const result = checkDirectory(CLEAN);
    expect(result.checkedCalls).toBeGreaterThanOrEqual(1);
    expect(result.findings).toEqual([]);
  });

  it("fails on missing required and unknown with: keys", () => {
    const result = checkDirectory(VIOLATING);
    const codes = result.findings.map((f) => f.code).sort();
    expect(codes).toContain("missing-input");
    expect(codes).toContain("unknown-input");
    expect(
      result.findings.some(
        (f) => f.code === "missing-input" && f.inputName === "environment",
      ),
    ).toBe(true);
    expect(
      result.findings.some(
        (f) => f.code === "unknown-input" && f.inputName === "cluster_name",
      ),
    ).toBe(true);
  });

  it("fails when a required input without default is omitted", () => {
    const result = checkDirectory(MISSING);
    expect(result.findings.length).toBeGreaterThanOrEqual(1);
    expect(result.findings.every((f) => f.code === "missing-input")).toBe(true);
    expect(
      result.findings.some((f) => f.inputName === "notify"),
    ).toBe(true);
  });
});
