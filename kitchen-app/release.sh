#!/bin/bash
# Builds the real file and writes version.json next to it. usage: release.sh <keystore> <password file>
set -euo pipefail
KS=$(realpath -e "$1"); PF=$(realpath -e "$2"); cd "$(dirname "$0")"
./build.sh ../kitchen-test/index.html "$KS" "$(cat "$PF")" shalat.apk
V=$(sed -n 's/.*versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml)
grep -q "int VERSION = $V;" src/online/cohenfamily/shalat/RemoteService.java
echo "{\"v\": $V, \"apk\": \"shalat.apk\", \"sha256\": \"$(sha256sum shalat.apk | cut -d' ' -f1)\"}" | tee version.json
