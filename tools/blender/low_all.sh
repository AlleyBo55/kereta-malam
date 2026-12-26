#!/bin/bash
# reduces every built passenger to its web mesh, 3 at a time (skips ones already newer than their source)
S=${KRL_S:?}; cd "$(dirname "$0")"; mkdir -p $S/low
for f in $S/cast/*.blend; do b=$(basename $f .blend); [ $S/low/$b.blend -nt $f ] || echo $b; done | xargs -P 3 -n 1 sh -c 'perl -e "alarm 120; exec @ARGV" /Applications/Blender.app/Contents/MacOS/Blender -b -t 3 '$S'/cast/$0.blend -P low.py -- '$S'/low 2>&1 | grep -E "KRL|Error" | cut -c1-90'
echo "web meshes $(ls $S/low/*.blend | wc -l)"
