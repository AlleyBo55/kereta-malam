#!/bin/bash
# Rebuilds every passenger and the carriage light. Resumable: finished files are skipped. Work files live in .work (never in /tmp).
# usage: build.sh            full run      |  build.sh one <id>   one person's mesh
P=$(cd "$(dirname "$0")/.."; pwd); S=$P/.work; BL=/Applications/Blender.app/Contents/MacOS/Blender
export KRL_S=$S KRL_OUT=$S/out KRL_CAST_DIR=cast2 KRL_SETTLE=26 KRL_Q=2.2; cd $P/tools/blender; mkdir -p $S/{rig,cast2,cast3,low3,bk3,bkO,raw,tmp}
lim(){ perl -e 'alarm shift; exec @ARGV' "$@"; }
if [ "$1" = one ]; then p=$2; [ -s $S/low3/$p.blend ] && exit
  [ -s $S/cast2/$p.blend ] || { lim 300 $BL -b -t 3 --factory-startup -P person.py -- cast.json $p $S/tmp > $S/cast2/$p.log 2>&1; [ -s $S/tmp/$p.blend ] && mv $S/tmp/$p.blend $S/cast2/$p.blend || { echo "FAILED $p $(grep -E Error $S/cast2/$p.log | tail -1)"; exit; }; }
  ./rig_one.sh $p | grep Error
  lim 180 $BL -b -t 2 $S/cast2/$p.blend -P face_fix.py -- $S $S/cast3 2>&1 | grep Error
  lim 240 $BL -b -t 2 $S/cast3/$p.blend -P low.py -- $S/tmp 2>&1 | grep -E "KRL low|Error" | cut -c1-50; [ -s $S/tmp/$p.blend ] && mv $S/tmp/$p.blend $S/low3/$p.blend; exit; fi
until [ -f $S/lash_topo.npz ]; do sleep 3; done
$BL -b --factory-startup -P carriage.py -- $S/car 2>&1 | grep -E "KRL c|Error" | cut -c1-80
python3 -c "import json;print('\n'.join(p['id'] for p in json.load(open('cast.json'))))" > $S/ids.txt; N=$(wc -l < $S/ids.txt)
nice -n 5 xargs -P 3 -n 1 $P/tools/build.sh one < $S/ids.txt; n=$(ls $S/low3/*.blend | wc -l); echo "MESHES $n of $N"; [ $n -ge $N ] || { echo INCOMPLETE; exit 1; }
for i in $(cat $S/ids.txt); do [ -f $S/bk3/${i}_hair.npy ] || rm -f $S/bk3/$i.npy $S/bk3/${i}_alb.npy; done
for k in 0 1; do (KRL_S=$S RES=4096 SPP=112 $BL -b $S/car/carriage.blend -P bake_people.py -- $S/low3 $S/bk3 $k/2 2>&1 | grep --line-buffered -E "^KRL|Error" > $S/bake3_$k.log) & done; wait; echo "BAKED $(ls $S/bk3/*_alb.npy | wc -l)"
split -l 27 $S/ids.txt $S/idp_; for f in $S/idp_a?; do $BL -b --factory-startup -P denoise.py -- $S/bk3 $(cat $f) 2>&1 | grep -cE "KRL dn" & done; wait; echo CLEANED
mkdir -p $S/none $S/bkE
$BL -b --factory-startup -P export.py -- people $S/raw $S/low3 $S/bk3 $S/rig 2>&1 | grep -E "KRL people|Error"; echo EXPORTED
$S/carbake.sh $S/low3 $S/bkO; $S/carbake.sh $S/none $S/bkE; for b in bkO bkE; do $BL -b --factory-startup -P denoise.py -- $S/$b lm_big lm_rest 2>&1 | grep "KRL dn"; done
$BL -b $S/car/carriage.blend -P export.py -- car $S/raw $S/bkO $S/bkE 2>&1 | grep Error; echo ALLDONE
