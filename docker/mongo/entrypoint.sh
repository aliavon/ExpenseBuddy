#!/bin/sh
# Starts mongod with access control and a replica-set keyfile, and creates the
# users in the background once the node is up.
set -e

umask 077
mkdir -p /etc/mongo-auth
printf '%s' "$MONGO_KEYFILE_SECRET" > /etc/mongo-auth/keyfile
chown -R mongodb:mongodb /etc/mongo-auth
chmod 400 /etc/mongo-auth/keyfile

sh /docker/mongo/bootstrap.sh &

exec docker-entrypoint.sh mongod --replSet rs0 --bind_ip_all --keyFile /etc/mongo-auth/keyfile
