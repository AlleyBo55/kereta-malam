#!/bin/bash
# After the people: clean their light, then the carriage by day (with people / empty) and by night (tubes only). One job at a time.
P=$(cd "$(dirname "$0")/.." && pwd); S=$P/.work; R=$S/raw5; BL=/Applications/Blender.app/Contents/MacOS/Blender; cd $P/tools/blender; export KRL_S=$S KRL_CAST_DIR=cast2
guard(){ "$@" & local j=$! low=0 f; while kill -0 $j 2>/dev/null; do f=$(memory_pressure -Q | awk '/free percentage/{print $5+0}'); [ "$f" -lt 18 ] && low=$((low+1)) || low=0; [ $low -ge 3 ] && { echo "LOW MEMORY $f%: stopped"; kill -9 $j; exit 9; }; sleep 2; done; wait $j; }
b(){ guard nice -n 15 $BL -b "$@" 2>&1 | grep -E "KRL (lm|dn|env|people|car)|Error|LOW" | cut -c1-140; sleep 4; }
while pgrep -f tools/gentle.sh >/dev/null; do sleep 3; done; [ $(ls $S/bk5/*_hair.npy | wc -l) -ge 5 ] || { echo "people missing"; exit 1; }
for p in g01 a01 s08 c04 c03; do [ -f $S/bk5/${p}_dn.npy ] || b --factory-startup -t 4 -P denoise.py -- $S/bk5 $p; done
b --factory-startup -P export.py -- people $R $S/low5 $S/bk5 $S/rig; echo PEOPLE
b --factory-startup -t 4 -P carriage.py -- $S/car
b $S/car/carriage.blend -t 4 -P fix_normals.py   # seats go black without this
mkdir -p $S/none $S/bkN; export SPP=128
for k in O:low5 E:none N:none; do d=$S/bk${k%%:*}; l=$S/${k##*:}; [ ${k%%:*} = N ] && export NIGHT=1; for q in big rest; do [ -f $d/lm_${q}_dn.npy ] || { b $S/car/carriage.blend -t 4 -P bake_car.py -- $l $d $q; b --factory-startup -t 4 -P denoise.py -- $d lm_$q; }; done; done
b $S/car/carriage.blend -t 4 -P bake_car.py -- $S/none $S/bkN env; echo "ALLDONE $(date +%T)"
