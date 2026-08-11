#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkDirectory } from "./contract.js";
import { renderMarkdownReport } from "./report.js";

export interface CliOptions {
  root: string;
  report?: string;
  help: boolean;
  version: boolean;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    root: process.cwd(),
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--version" || arg === "-V") {
      options.version = true;
      continue;
    }
    if (arg === "--root" || arg === "-r") {
      const value = argv[++i];
      if (!value) {
        throw new Error(`${arg} requires a directory path`);
      }
      options.root = path.resolve(value);
      continue;
    }
    if (arg === "--report") {
      const value = argv[++i];
      if (!value) {
        throw new Error("--report requires an output file path");
      }
      options.report = value;
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }
    options.root = path.resolve(arg);
  }

  return options;
}

export function helpText(): string {
  return `reusable-workflow-contract — validate caller with: vs workflow_call inputs

Usage:
  reusable-workflow-contract [options] [root]

Options:
  -r, --root <dir>     Repository root to scan (default: cwd)
      --report <file>  Write markdown report to file (also printed)
  -h, --help           Show help
  -V, --version        Show version

Exit codes:
  0  all same-repo reusable calls match their contracts
  1  missing required inputs and/or unknown with: keys
  2  usage / runtime error

Scope (v0.1):
  Scans <root>/.github/workflows/*.{yml,yaml}
  Checks jobs with uses: ./... (same-repo only)
  Compares with: keys to on.workflow_call.inputs
`;
}

export function runCli(
  argv: string[],
  io = {
    log: console.log.bind(console),
    error: console.error.bind(console),
  },
): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (err) {
    io.error(err instanceof Error ? err.message : String(err));
    io.error("");
    io.error(helpText());
    return 2;
  }

  if (options.help) {
    io.log(helpText());
    return 0;
  }

  if (options.version) {
    io.log("0.1.0");
    return 0;
  }

  try {
    const result = checkDirectory(options.root);
    const markdown = renderMarkdownReport(result);
    io.log(markdown);

    if (options.report) {
      const reportPath = path.isAbsolute(options.report)
        ? options.report
        : path.resolve(process.cwd(), options.report);
      fs.mkdirSync(path.dirname(reportPath), { recursive: true });
      fs.writeFileSync(reportPath, markdown, "utf8");
      io.log(`Wrote markdown report: ${reportPath}`);
    }

    return result.findings.length > 0 ? 1 : 0;
  } catch (err) {
    io.error(err instanceof Error ? err.message : String(err));
    return 2;
  }
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    const self = path.resolve(fileURLToPath(import.meta.url));
    const invoked = path.resolve(entry);
    return self.toLowerCase() === invoked.toLowerCase();
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exitCode = runCli(process.argv.slice(2));
}
