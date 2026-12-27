#!/bin/sh
# Writes the starting config on the first run, then starts AdGuard Home.
set -eu
CONFIG=/opt/adguardhome/conf/AdGuardHome.yaml

if [ ! -f "/usr/share/zoneinfo/$TZ" ]; then
    echo "TZ=$TZ is not a time zone. Use a name such as Europe/London." >&2
    exit 1
fi
if [ ! -f "$CONFIG" ]; then
    sed "s|__TZ__|$TZ|" /opt/airlock/AdGuardHome.yaml > "$CONFIG"
fi
exec /opt/adguardhome/AdGuardHome --no-check-update -c "$CONFIG" -w /opt/adguardhome/work
