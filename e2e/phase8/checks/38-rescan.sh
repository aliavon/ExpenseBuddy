#!/bin/sh
# Re-runs the secret and static scanners of the audit; both must report nothing.
set -e
cd "$(dirname "$0")/../../.."
gitleaks git --no-banner .
gitleaks dir --no-banner .
uvx --python 3.13 --no-build --exclude-newer P7D semgrep@1.174.0 scan --config=auto --severity=ERROR --error --metrics=on .
