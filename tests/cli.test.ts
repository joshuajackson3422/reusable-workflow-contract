import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { helpText, parseArgs, runCli } from "../src/cli.js";

const PACKAGE_ROOT = path.resolve(import.meta.dirname, "..");
const CLEAN = path.join(PACKAGE_ROOT, "fixtures", "clean");
const VIOLATING = path.join(PACKAGE_ROOT, "fixtures", "violating");

describe("CLI", () => {
  it("prints help via --help and exits 0", () => {
    const logs: string[] = [];
    const code = runCli(["--help"], {
      log: (msg) => logs.push(String(msg)),
      error: () => undefined,
    });
    expect(code).toBe(0);
    expect(logs.join("\n")).toContain("Usage:");
    expect(helpText()).toContain("workflow_call");
  });

  it("exits 0 on clean fixture and 1 on violating fixture", () => {
    const cleanCode = runCli(["--root", CLEAN], {
      log: () => undefined,
      error: () => undefined,
    });
    expect(cleanCode).toBe(0);

    const badCode = runCli(["--root", VIOLATING], {
      log: () => undefined,
      error: () => undefined,
    });
    expect(badCode).toBe(1);
  });

  it("writes optional markdown report and rejects unknown flags", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rwc-cli-"));
    const report = path.join(tmp, "out.md");

    const code = runCli(["--root", VIOLATING, "--report", report], {
      log: () => undefined,
      error: () => undefined,
    });
    expect(code).toBe(1);
    expect(fs.existsSync(report)).toBe(true);
    expect(fs.readFileSync(report, "utf8")).toContain(
      "reusable-workflow-contract report",
    );

    const opts = parseArgs([CLEAN]);
    expect(path.resolve(opts.root)).toBe(path.resolve(CLEAN));
    expect(() => parseArgs(["--nope"])).toThrow(/Unknown option/);
  });
});
