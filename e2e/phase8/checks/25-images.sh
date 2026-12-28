# Builds the four production images with strict TLS and checks how they run.
set -e
fail() { echo "FAIL: $1"; exit 1; }

if grep -rniE "strict-?ssl" packages/*/Dockerfile*; then fail "a Dockerfile turns TLS verification off"; fi
echo "no Dockerfile disables strict SSL"

for f in packages/*/Dockerfile*; do
  # every yarn install line must be frozen
  bad=$(grep -nE "yarn( install)?( |$)" "$f" | grep -E "RUN" | grep -vE "frozen-lockfile|yarn build|yarn cache" || true)
  [ -z "$bad" ] || fail "$f installs without --frozen-lockfile: $bad"
done
echo "every yarn install uses --frozen-lockfile"

for p in server client telegram-bot backup; do
  docker build -q -t "p8check-$p" "packages/$p" > /dev/null || fail "image $p does not build"
  echo "image $p builds"
done

for p in server telegram-bot; do
  v=$(docker run --rm --entrypoint node "p8check-$p" --version)
  case "$v" in v22.*) echo "$p image runs Node $v";; *) fail "$p image runs $v, not Node 22";; esac
  cmd=$(docker inspect --format '{{json .Config.Cmd}}' "p8check-$p")
  [ "$cmd" = '["node","index.js"]' ] || fail "$p image command is $cmd, not node index.js"
  echo "$p image command: $cmd"
done

if docker run --rm --entrypoint sh p8check-server -c 'test -e node_modules/.bin/nodemon'; then fail "the server image contains nodemon"; fi
echo "the server image has production dependencies only (no nodemon)"
