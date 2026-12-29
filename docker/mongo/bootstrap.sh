#!/bin/sh
# Idempotent: initiates the single-node replica set, creates the root user through
# the localhost exception on first start, then creates or updates the application
# user (readWrite on its own database only). Runs on every container start.
umask 077
PORT=${DATABASE_PORT:-27017}

for name in MONGO_ROOT_USER MONGO_ROOT_PASSWORD MONGO_APP_USER MONGO_APP_PASSWORD MONGO_APP_DB; do
  eval "value=\${$name}"
  case "$value" in
    ''|*[!A-Za-z0-9._~-]*)
      echo "bootstrap: $name must be set and use only letters, digits and . _ ~ - (it is placed in connection URIs)" >&2
      exit 1
      ;;
  esac
done

SCRIPT=$(mktemp /tmp/mongo-bootstrap.XXXXXX)
trap 'rm -f "$SCRIPT"' EXIT
cat > "$SCRIPT" <<JS
var rootUser = '$MONGO_ROOT_USER', rootPassword = '$MONGO_ROOT_PASSWORD';
var appUser = '$MONGO_APP_USER', appPassword = '$MONGO_APP_PASSWORD', appDb = '$MONGO_APP_DB';
if (!db.isMaster().setName) {
  var init = rs.initiate({_id: 'rs0', members: [{_id: 0, host: 'expenseBuddyMongoDB:$PORT'}]});
  if (init.ok !== 1) { print('rs.initiate failed: ' + tojson(init)); quit(1); }
}
for (var i = 0; i < 60 && !db.isMaster().ismaster; i++) { sleep(1000); }
if (!db.isMaster().ismaster) { print('node did not become primary'); quit(1); }
var admin = db.getSiblingDB('admin');
if (!admin.auth(rootUser, rootPassword)) {
  admin.createUser({user: rootUser, pwd: rootPassword, roles: [{role: 'root', db: 'admin'}]});
  if (!admin.auth(rootUser, rootPassword)) { print('root user created but cannot authenticate'); quit(1); }
}
var target = db.getSiblingDB(appDb);
var roles = [{role: 'readWrite', db: appDb}];
if (target.getUser(appUser)) { target.updateUser(appUser, {pwd: appPassword, roles: roles}); }
else { target.createUser({user: appUser, pwd: appPassword, roles: roles}); }
print('bootstrap: replica set primary, root and application users ready');
JS

attempt=0
until mongo --quiet --port "$PORT" "$SCRIPT"; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then echo "bootstrap: gave up after $attempt attempts" >&2; exit 1; fi
  sleep 2
done
