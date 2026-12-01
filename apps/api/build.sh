#!/bin/sh
# Runs in the Lambforge builder. index.js is already bundled by
# `npx @gapi/gcli build` on the machine that deploys, so nothing is built here.
cd ${SRC_PKG}
cp -r ${SRC_PKG} ${DEPLOY_PKG}
