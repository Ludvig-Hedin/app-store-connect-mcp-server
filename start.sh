#!/bin/sh
# Launcher for the App Store Connect MCP server.
# Reinstalls packages and rebuilds if a cleanup removed them, so the server
# never silently fails to connect.
cd "$(dirname "$0")" || exit 1
if [ ! -d node_modules/@modelcontextprotocol/sdk ]; then
  npm ci --no-audit --no-fund >&2 || exit 1
fi
if [ ! -f dist/src/index.js ]; then
  npm run build >&2 || exit 1
fi
exec node dist/src/index.js
