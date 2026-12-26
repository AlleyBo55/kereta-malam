#!/bin/bash
# One light job at a time. Low priority, few threads, rests between people, and stops itself if the Mac runs short of memory.
P=$(cd "$(dirname "$0")/.." && pwd); S=$P/.work; BL=/Applications/Blender.app/Contents/MacOS/Blender; KB=${KB:-bk5}; mkdir -p $S/$KB; cd $P/tools/blender; export KRL_S=$S KRL_CAST_DIR=cast2
guard(){ # run a command, stop it when free memory stays under 18%
  "$@" & local j=$! low=0; while kill -0 $j 2>/dev/null; do f=$(memory_pressure -Q | awk '/free percentage/{print $5+0}'); [ "$f" -lt 18 ] && low=$((low+1)) || low=0; [ $low -ge 3 ] && { echo "LOW MEMORY $f%: stopped"; kill $j; sleep 2; kill -9 $j 2>/dev/null; exit 9; }; sleep 2; done; wait $j; }
for p in $*; do [ -f $S/$KB/${p}_hair.npy ] && { echo "have $p"; continue; }; rm -f $S/$KB/$p.npy $S/$KB/${p}_alb.npy
  export RES=${RES:-4096} SPP=${SPP:-72}; guard nice -n 15 $BL -b -t 4 $S/car/carriage.blend -P bake_people.py -- $S/low5 $S/$KB 0/1 $p > $S/${KB}_$p.log 2>&1; grep -E "^KRL baked|Error" $S/${KB}_$p.log | cut -c1-120; echo "$(date +%T) free $(memory_pressure -Q | awk '/free percentage/{print $5}')"; sleep 12; done; echo LITDONE
