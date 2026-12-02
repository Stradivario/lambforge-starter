#!/bin/sh
# index.js is already bundled by `npx @gapi/gcli build` (jose included).
cd ${SRC_PKG}
cp -r ${SRC_PKG} ${DEPLOY_PKG}
