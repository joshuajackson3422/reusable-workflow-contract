import type { ContractResult } from "./types.js";

/** Render a concise markdown report for stdout / Action artifacts. */
export function renderMarkdownReport(result: ContractResult): string {
  const lines: string[] = [];
  lines.push("# reusable-workflow-contract report");
  lines.push("");
  lines.push(`- root: \`${result.root}\``);
  lines.push(`- local calls checked: ${result.checkedCalls}`);
  lines.push(`- findings: ${result.findings.length}`);
  lines.push("");

  if (result.findings.length === 0) {
    lines.push("No contract violations.");
    lines.push("");
    return lines.join("\n");
  }

  lines.push("## Findings");
  lines.push("");
  for (const finding of result.findings) {
    const input = finding.inputName ? ` input=\`${finding.inputName}\`` : "";
    lines.push(
      `- **${finding.code}** \`${finding.callerFile}\` job=\`${finding.callerJob}\`${input}: ${finding.message}`,
    );
  }
  lines.push("");
  return lines.join("\n");
}
