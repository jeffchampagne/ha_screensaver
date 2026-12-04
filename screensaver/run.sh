#!/bin/sh
# Supervisor writes /data/options.json as root mode 0600 on every start.
# The server runs as node, so copy the file into a directory only node can
# enter, then drop privileges. The copy is mode 0600, not world-readable.
set -eu
cd /app
mkdir -p /app/data

if [ "$(id -u)" = "0" ]; then
  chown -R node:node /app/data
  if [ -d /data ]; then
    chown node:node /data
  fi
  # The name supervisor still resolves on the host network, but that proxy only
  # accepts an add-on supervisor token. A saved Home Assistant token is rejected
  # there (Unknown Home Assistant API access). A blank ha_url uses core on this host.
  # A ha_url set in the panel still wins over this default.
  ha="HA_URL=http://127.0.0.1:8123"
  cmd="cd /app && ${ha} exec node src/server.js"
  if [ -f /data/options.json ]; then
    dir=/tmp/screensaver-options
    rm -rf "$dir"
    mkdir -m 700 "$dir"
    cp /data/options.json "$dir/options.json"
    chmod 600 "$dir/options.json"
    chown -R node:node "$dir"
    cmd="cd /app && ADDON_OPTIONS=/tmp/screensaver-options/options.json ${ha} exec node src/server.js"
  fi
  exec su -s /bin/sh node -c "$cmd"
fi
exec node src/server.js
