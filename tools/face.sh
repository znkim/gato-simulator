#!/bin/bash
# usage: face.sh outname [extra query]  -> 얼굴 앞/옆/위/3-4 시트
S="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
Q="anim=rest&age=${AGE:-1}&ui=0&freeze=1&fov=8&$2"
"$S/shot.sh" f1 "$Q&cam=0,0.0,1,0.36,0.335,0.2" >/dev/null &
"$S/shot.sh" f2 "$Q&cam=-1,0.0,0,0.36,0.335,0.2" >/dev/null &
"$S/shot.sh" f3 "$Q&cam=0,1,0.01,0.36,0.335,0.2" >/dev/null &
"$S/shot.sh" f4 "$Q&cam=-0.6,0.15,0.8,0.36,0.335,0.2" >/dev/null &
wait
python - "$S" "$1" <<'PYEOF'
import sys
from PIL import Image
S=sys.argv[1]+'/'
ims=[Image.open(S+n+'.png').crop((300,60,1000,760)) for n in ['f1','f2','f3','f4']]
sheet=Image.new('RGB',(1400,1400))
for i,im in enumerate(ims): sheet.paste(im,((i%2)*700,(i//2)*700))
sheet.save(S+sys.argv[2]+'.png')
PYEOF
