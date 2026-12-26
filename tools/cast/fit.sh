#!/bin/zsh
# The second half of build.sh: refit, relight and pack with the clothes already draped.
set -e; B=${1:-.work/cast}; PY=/Applications/Blender.app/Contents/Resources/5.1/python/bin/python3.13; export OMP_NUM_THREADS=2
one(){ $PY tools/cast/assemble.py $1 $2 | tail -1; RAYS=$3 $B/light .work/cast/$1$2.scene .work/cast/$1$2.light .work/cast/$1$2.hair $4 $5; }
one visitor "" 256 3000 ghost & one guide "" 256 3900 guide & one visitor -s 128 1000 ghost & one guide -s 128 1500 guide & wait
$PY tools/cast/strands.py visitor guide visitor-s guide-s >/dev/null; node tools/cast/pack.mjs visitor guide visitor-s guide-s
