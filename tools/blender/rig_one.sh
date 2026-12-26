#!/bin/bash
S=${KRL_S:?}; cd "$(dirname "$0")"; mkdir -p $S/rig; [ -f $S/rig/$1.npz ] && exit 0
KRL_RIG=1 perl -e 'alarm 60; exec @ARGV' /Applications/Blender.app/Contents/MacOS/Blender -b -t 2 --factory-startup -P person.py -- cast.json $1 $S/rig 2>&1 | grep -E "KRL .* rig|Error"
