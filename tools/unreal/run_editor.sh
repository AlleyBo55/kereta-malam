#!/bin/bash
# Like run.sh but with the full editor (Slate available), still off-screen.
UE="/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
perl -e 'alarm shift; exec @ARGV' "${4:-170}" "$UE" "$1/KRL.uproject" -ExecutePythonScript="$2" -nullrhi -unattended -nosplash -nopause -nosound -stdout -FullStdOutLogOutput > "$3" 2>&1
echo "$(basename "$3") exit $?"
