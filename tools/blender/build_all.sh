#!/bin/bash
# builds every missing passenger, 3 at a time: build_all.sh [ids...]
S=${KRL_S:?}; cd "$(dirname "$0")"; mkdir -p "$S/cast"
IDS=${@:-$(python3 -c "import json;print(*[p['id'] for p in json.load(open('cast.json'))])")}
printf '%s\n' $IDS | xargs -P 3 -n 1 ./build_one.sh
echo "built $(find "$S/cast" -name '*.blend' | wc -l)"
