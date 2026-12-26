#!/bin/bash
# usage: run.sh <project dir> <script.py> <log> [seconds]   (headless, no GPU needed)
UE="/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd"
perl -e 'alarm shift; exec @ARGV' "${4:-170}" "$UE" "$1/KRL.uproject" -run=pythonscript -script="$2" -nullrhi -unattended -nosplash -nopause -stdout -FullStdOutLogOutput > "$3" 2>&1
echo "$(basename "$3") exit $?"
