#!/bin/zsh
# Rebuild the car three woman from .work/floral. Usage: tools/cast/build.sh [bin folder] (default .work/cast)
set -e; B=${1:-.work/cast}; PY=/Applications/Blender.app/Contents/Resources/5.1/python/bin/python3.13; export OMP_NUM_THREADS=2
$PY tools/cast/pose.py; $PY tools/cast/prepare.py >/dev/null; for k in gown tee; do $B/dress $k .work/cast/joints.txt .work/cast/$k.bin | tail -1 & done; wait
${0:h}/fit.sh $B
