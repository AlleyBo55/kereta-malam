#!/bin/bash
# build_one.sh <id>: builds one passenger unless it already exists
S=${KRL_S:?}; cd "$(dirname "$0")"; mkdir -p "$S/cast"; [ -f "$S/cast/$1.blend" ] && exit 0
perl -e 'alarm 150; exec @ARGV' /Applications/Blender.app/Contents/MacOS/Blender -b -t 3 --factory-startup -P person.py -- cast.json "$1" "$S/cast" > "$S/cast/$1.log" 2>&1
[ -f "$S/cast/$1.blend" ] || echo "FAILED $1: $(grep -E 'Error' "$S/cast/$1.log" | tail -1)"
