#!/bin/sh
# Static site: publish the uploaded files as they are (nothing is built here).
cp -r ${SRC_PKG}/. ${DEPLOY_PKG}/
