#!/usr/bin/env bash
# Follows the first-deployment steps of docs/deployment.md literally on a clean clone of the
# current commit: the bash blocks of steps 2 to 5 are extracted from the document and run.
# Passes when the stack is healthy and answers over HTTPS with a self-signed certificate.
# Needs Docker, free ports 80 and 443, and no other stack using the fixed container names.
set -euo pipefail
export MSYS_NO_PATHCONV=1

root=$(cd "$(dirname "$0")/../../.." && pwd)
work=$(mktemp -d)
cleanup() {
  (cd "$work/expensebuddy" 2>/dev/null && docker compose down -v --remove-orphans >/dev/null 2>&1) || true
  rm -rf "$work"
}
trap cleanup EXIT

git clone -q --no-hardlinks -c core.autocrlf=false "$root" "$work/expensebuddy"
(cd "$work/expensebuddy" && git checkout -q "$(git -C "$root" rev-parse HEAD)")

# bash blocks between the first-deployment heading and the variables heading, minus step 1
awk '
  /^## First deployment/ {on=1; next}
  /^## Environment variables/ {on=0}
  on && /^```bash/ {inblock=1; n++; next}
  on && /^```/ {inblock=0; next}
  on && inblock && n>1 {print}
' "$root/docs/deployment.md" > "$work/steps.sh"

if [ ! -s "$work/steps.sh" ]; then echo "no steps extracted from docs/deployment.md" >&2; exit 1; fi
echo "--- steps run from the runbook:"; cat "$work/steps.sh"; echo "---"

cd "$work/expensebuddy"
bash -euo pipefail "$work/steps.sh" > "$work/steps.out" 2>&1 || { cat "$work/steps.out"; exit 1; }
cat "$work/steps.out"

docker compose ps --format '{{.Service}} {{.Status}}'
for service in server mongo redis; do
  status=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q "$service")")
  [ "$status" = healthy ] || { echo "$service is $status, expected healthy" >&2; exit 1; }
done
grep -q '^200$' "$work/steps.out" || { echo "HTTPS root did not answer 200" >&2; exit 1; }
grep -q '"__typename":"Query"' "$work/steps.out" || { echo "GraphQL did not answer over HTTPS" >&2; exit 1; }
echo "first deployment: stack healthy, HTTPS answers with the self-signed certificate"
