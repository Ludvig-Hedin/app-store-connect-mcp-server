#!/bin/sh
# Launcher for the App Store Connect MCP server.
# Reinstalls packages and rebuilds when a cleanup removed them or the source
# is newer than the build, so the server never silently fails to connect.
# Only the server itself may write to stdout (MCP stdio); everything else goes to stderr.
cd "$(dirname "$0")" >/dev/null || exit 1
if [ ! -d node_modules/@modelcontextprotocol/sdk ]; then
  npm ci --no-audit --no-fund >&2 || exit 1
fi
if [ ! -f dist/src/index.js ] || [ ! -f dist/src/utils/safety.js ] || [ ! -f dist/src/handlers/builds.js ] \
  || [ -n "$(find src -name '*.ts' -newer dist/src/index.js 2>/dev/null | head -1)" ]; then
  npm run build >&2 || exit 1
fi
exec node dist/src/index.js
