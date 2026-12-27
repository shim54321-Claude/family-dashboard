#!/bin/bash
set -x
timeout 900 python3 $GITHUB_WORKSPACE/kitchen-app/ci/menus.py $GITHUB_WORKSPACE/out $GITHUB_WORKSPACE/apk/shalat.apk
true
