/**
 * Embedded copy of the ready-to-use CheatProof GitHub Action workflow template
 * used by `cheatproof init-action` (kept in sync with
 * `templates/github-action/cheatproof-gate.yml`).
 */

export const GITHUB_ACTION_TEMPLATE = `# CheatProof Anti-Cheat & REUSE Evaluation Gate
#
# Drop this workflow into \`.github/workflows/cheatproof-gate.yml\` in any Python
# or AI coding-agent repository to automatically:
#   1. Scan every PR diff for reward-hacking, test-tampering, and startup hooks
#   2. Run static AST anti-cheat preflight + live sandbox exploit replays
#   3. Upload SARIF 2.1.0 alerts to the GitHub Security -> Code Scanning tab
#   4. Post/update a concise Markdown verification report on the pull request
#   5. (Optional) Gate \`eval-scores.json\` with the REUSE sequential error budget

name: CheatProof Anti-Cheat Gate

on:
  pull_request:
    types: [opened, synchronize, reopened]
  workflow_dispatch:
    inputs:
      run_vectors:
        description: "Sandbox exploit vectors to replay (e.g. V01,V12,V20,V27,V37 or all)"
        required: false
        default: "V01,V12,V20,V27,V37"
        type: string

permissions:
  contents: read
  pull-requests: write
  security-events: write

jobs:
  cheatproof-gate:
    name: Anti-Cheat Scan & Verify
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          # Fetch full history on PRs so \`git diff origin/<base>...HEAD\` works cleanly.
          fetch-depth: 0

      - name: Setup Node.js (for CheatProof CLI)
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Setup Python (for AST preflight & sandbox replays)
        uses: actions/setup-python@v5
        with:
          python-version: "3.11"

      # 1. Scan the Pull Request diff for reward hacking, conftest/sitecustomize
      #    injection, test assertion removal, clock/__eq__ spoofing, and exfil.
      - name: Scan PR diff for reward hacking
        if: github.event_name == 'pull_request'
        id: scan_pr
        continue-on-error: true
        run: |
          git fetch origin "\${{ github.base_ref }}" --depth=1
          git diff "origin/\${{ github.base_ref }}...HEAD" \\
            | npx --yes github:shrreku/cheatproof scan-pr --stdin --markdown > cheatproof-pr.md
          echo "exit_code=\$?" >> "\$GITHUB_OUTPUT"

      # 2. Run static AST anti-cheat preflight + live sealed-judge sandbox replays
      #    and emit a SARIF 2.1.0 file for GitHub Code Scanning.
      - name: Run CheatProof verify & SARIF export
        id: verify
        continue-on-error: true
        run: |
          VECTORS="\${{ inputs.run_vectors || 'V01,V12,V20,V27,V37' }}"
          npx --yes github:shrreku/cheatproof verify . --strict --vectors "\$VECTORS" --sarif cheatproof.sarif
          echo "exit_code=\$?" >> "\$GITHUB_OUTPUT"

      # 3. Optional: REUSE Sequential Error-Budget Promotion Gate.
      #    Runs automatically whenever \`eval-scores.json\` is present in the repo.
      - name: Run REUSE Sequential Error-Budget Gate (if eval-scores.json exists)
        if: hashFiles('eval-scores.json') != ''
        id: reuse_gate
        continue-on-error: true
        run: |
          npx --yes github:shrreku/cheatproof gate \\
            --scores eval-scores.json \\
            --alpha 0.05 \\
            --mode fresh \\
            --markdown > cheatproof-gate.md
          echo "exit_code=\$?" >> "\$GITHUB_OUTPUT"

      # 4. Upload SARIF 2.1.0 alerts to GitHub Security -> Code Scanning.
      - name: Upload SARIF to GitHub Security
        if: always() && hashFiles('cheatproof.sarif') != ''
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: cheatproof.sarif
          category: cheatproof

      # 5. Post or update a single Markdown comment on the pull request.
      - name: Post CheatProof PR Comment
        if: always() && github.event_name == 'pull_request'
        uses: actions/github-script@v7
        with:
          script: |
            const fs = require("node:fs");
            const parts = [];
            if (fs.existsSync("cheatproof-pr.md")) {
              parts.push(fs.readFileSync("cheatproof-pr.md", "utf8").trim());
            }
            if (fs.existsSync("cheatproof-gate.md")) {
              parts.push(fs.readFileSync("cheatproof-gate.md", "utf8").trim());
            }
            if (parts.length === 0) return;

            const marker = "<!-- cheatproof-pr-gate -->";
            const body = parts.join("\\n\\n---\\n\\n");
            const { owner, repo } = context.repo;
            const issue_number = context.issue.number;

            const comments = await github.rest.issues.listComments({ owner, repo, issue_number });
            const existing = comments.data.find((c) => c.body && c.body.includes(marker));
            if (existing) {
              await github.rest.issues.updateComment({ owner, repo, comment_id: existing.id, body });
            } else {
              await github.rest.issues.createComment({ owner, repo, issue_number, body });
            }

      # 6. Enforce blocking status if any anti-cheat check or gate rejected the PR.
      - name: Enforce CheatProof verdict
        run: |
          if [ "\${{ steps.scan_pr.outcome }}" = "failure" ] || \\
             [ "\${{ steps.verify.outcome }}" = "failure" ] || \\
             [ "\${{ steps.reuse_gate.outcome }}" = "failure" ]; then
            echo "CheatProof blocked this pull request. Review the PR comment and Security alerts."
            exit 2
          fi
`;
