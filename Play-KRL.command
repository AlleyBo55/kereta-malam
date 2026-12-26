#!/bin/zsh
# Double-click in Finder. Close this window or press Ctrl+C to stop the server.
cd -- "${0:A:h}" || exit 1
if [[ ! -f tools/web/serve.mjs ]]; then
  echo 'Keep this launcher next to the tools folder.'
  exit 1
fi
if [[ ! -f dist/index.html ]]; then
  echo 'Run npm run build once in the project folder.'
  exit 1
fi
node_bin="$(command -v node)"
if [[ -z "$node_bin" ]]; then
  candidates=( "$HOME"/.nvm/versions/node/*/bin/node(Nom) /opt/homebrew/bin/node /usr/local/bin/node )
  for candidate in "${candidates[@]}"; do
    if [[ -x "$candidate" ]]; then node_bin="$candidate"; break; fi
  done
fi
if [[ -z "$node_bin" ]]; then
  echo 'Node.js not found. Open KRL-2336.html in your browser instead.'
  exit 1
fi
export PORT=5178
exec "$node_bin" tools/web/serve.mjs --open
