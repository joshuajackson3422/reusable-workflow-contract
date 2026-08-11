# reusable-workflow-contract

Platform and Actions maintainers who ship **same-repo reusable workflows** need a narrow check that every caller `with:` matches `on.workflow_call.inputs` — before CI burns minutes on a mistyped input. Pain: GitHub only fails at runtime (`Unexpected input` / missing required), and nearest tools (actionlint, zizmor, broad workflow SAST) either ignore input contracts or bury them among dozens of other rules. This package **only** contracts local `uses: ./...` callers against reusable `workflow_call` inputs.

## Features (v0.1)

- Scans `.github/workflows/*.{yml,yaml}`
- Finds jobs with `uses: ./...` (same-repo only)
- Parses called `on.workflow_call.inputs`
- Errors on **missing required** inputs and **unknown** `with:` keys (exit `1`)
- CLI + composite GitHub Action
- Windows- and Linux-safe paths

## 60-second quickstart

### bash

```bash
# from the repository root
npm install
npm test
node --import tsx src/cli.ts --help
node --import tsx src/cli.ts --root fixtures/clean
node --import tsx src/cli.ts --root fixtures/violating; echo "exit=$?"
```

### PowerShell

```powershell
# from the repository root
npm install
npm test
node --import tsx src/cli.ts --help
node --import tsx src/cli.ts --root fixtures/clean
node --import tsx src/cli.ts --root fixtures/violating; Write-Host "exit=$LASTEXITCODE"
```

After `npm run build`, the same commands work with `node dist/cli.js`.

## What it checks

Given a reusable workflow:

```yaml
on:
  workflow_call:
    inputs:
      environment:
        required: true
        type: string
      region:
        required: false
        type: string
        default: us-east-1
```

And a caller:

```yaml
jobs:
  deploy:
    uses: ./.github/workflows/reusable-deploy.yml
    with:
      environment: production
      # region optional — OK to omit
```

| Case | Result |
| --- | --- |
| Required input omitted (no `default`) | `missing-input` → exit 1 |
| `with:` key not declared on callee | `unknown-input` → exit 1 |
| Optional / defaulted input omitted | OK |
| Matching keys | exit 0 |

## CLI

```text
reusable-workflow-contract [options] [root]

  -r, --root <dir>     Repository root (default: cwd)
      --report <file>  Write markdown report
  -h, --help
  -V, --version
```

Exit codes: `0` clean, `1` contract violations, `2` usage/runtime error.

## Composite Action

```yaml
- uses: ./
  with:
    root: ${{ github.workspace }}
    report: contract-report.md
```

### Action inputs

| Input | Default | Description |
| --- | --- | --- |
| `root` | `${{ github.workspace }}` | Repo root containing `.github/workflows` |
| `report` | `contract-report.md` | Markdown report path (empty to skip file write via CLI still prints) |

## Fixtures

| Fixture | Expectation |
| --- | --- |
| `fixtures/clean` | exit 0 — caller `with:` matches contract |
| `fixtures/violating` | exit 1 — missing `environment` + unknown `cluster_name` |
| `fixtures/missing-required` | exit 1 — required `notify` omitted |

## v0.2 limitations (honest)

- **Same-repo only**: `owner/repo/.github/workflows/x.yml@ref` and reusable workflows from other repos are not fetched or checked.
- **Inputs only**: `secrets:` / `outputs:` contracts are not validated.
- **No expression evaluation**: values like `${{ inputs.x }}` are accepted as present; type coercion is not checked.
- **No `workflow_call` secrets required-map**, matrix/strategy callers, or reusable workflow nesting depth analysis.
- **YAML parse errors** are reported per file; schema beyond `workflow_call.inputs` is out of scope.

## License

MIT
