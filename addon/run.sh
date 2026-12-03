#!/bin/sh
# Home Assistant mounts /data as root. Hand the app files to the node user, then start.
set -eu
cd /app
mkdir -p /app/data
if [ "$(id -u)" = "0" ]; then
  chown -R node:node /app/data
  if [ -d /data ]; then
    chown node:node /data
  fi
  exec su -s /bin/sh node -c 'cd /app && exec node src/server.js'
fi
exec node src/server.js
