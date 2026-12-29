#!/bin/sh
# Starts mongod with access control and a replica-set keyfile, and creates the
# users in the background once the node is up.
set -e

# mongod accepts only base64 characters in a keyfile and says nothing useful when it does not
case "$MONGO_KEYFILE_SECRET" in
  ''|*[!A-Za-z0-9+/=]*)
    echo "entrypoint: MONGO_KEYFILE_SECRET must be set and use only letters, digits, + / = (for example: openssl rand -hex 48)" >&2
    exit 1
    ;;
esac

umask 077
mkdir -p /etc/mongo-auth
printf '%s' "$MONGO_KEYFILE_SECRET" > /etc/mongo-auth/keyfile
chown -R mongodb:mongodb /etc/mongo-auth
chmod 400 /etc/mongo-auth/keyfile

sh /docker/mongo/bootstrap.sh &

exec docker-entrypoint.sh mongod --replSet rs0 --bind_ip_all --keyFile /etc/mongo-auth/keyfile
