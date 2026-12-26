#!/bin/bash
# build + preview people in parallel: run_test.sh <cast.json> id...
S=${KRL_S:?}; BL=/Applications/Blender.app/Contents/MacOS/Blender; D=$(cd "$(dirname "$0")"; pwd); C=$1; shift; cd "$D"
for t in "$@"; do (rm -f $S/ppl/$t.blend $S/shots/${t}_0.png $S/shots/${t}_1.png; perl -e 'alarm 70; exec @ARGV' $BL -b --factory-startup -P person.py -- $C $t $S/ppl > $S/$t.log 2>&1; [ -f $S/ppl/$t.blend ] && $BL -b $S/ppl/$t.blend -P preview.py -- $S/shots/$t.png > $S/$t.p.log 2>&1) & done; wait
for t in "$@"; do grep -hE "^KRL|Error|line [0-9]+" $S/$t.log | grep -vE "rigid" | cut -c1-260; done
cd $S/shots; a=(); n=0; for t in "$@"; do for i in 0 1; do [ -f ${t}_$i.png ] && a+=(-i ${t}_$i.png) && n=$((n+1)); done; done; ffmpeg -v error -y "${a[@]}" -filter_complex "hstack=$n,scale='min(2400,iw)':-1" tt.png
