#!/bin/bash
# usage: pose.sh outname anim [extra]
S="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
Q="anim=$2&age=1&ui=0&white=1&freeze=1&fov=10&$3"
"$S/shot.sh" y1 "$Q&cam=0,0.02,1,0.9,0.2,-0.05" >/dev/null &
"$S/shot.sh" y2 "$Q&cam=-1,0.02,0,1.0,0.2,-0.02" >/dev/null &
"$S/shot.sh" y3 "$Q&cam=0,1,0.01,0.9,0.2,-0.1" >/dev/null &
"$S/shot.sh" y4 "$Q&cam=0,0.02,-1,0.9,0.2,-0.05" >/dev/null &
wait
python - "$S" "$1" <<'PYEOF'
import sys
from PIL import Image
S=sys.argv[1]+'/'
ims=[Image.open(S+n+'.png').crop((300,60,1000,760)) for n in ['y1','y2','y3','y4']]
sheet=Image.new('RGB',(1400,1400))
for i,im in enumerate(ims): sheet.paste(im,((i%2)*700,(i//2)*700))
sheet.save(S+sys.argv[2]+'.png')
PYEOF
