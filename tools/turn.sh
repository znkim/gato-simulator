#!/bin/bash
# usage: turn.sh outname "query"
S="C:/Users/김진호/AppData/Local/Temp/claude/509de25a1354e886/cc540f47-bc0f-46a8-92ef-8666172c86a7/scratchpad"
Q="$2"
"$S/shot.sh" w1 "$Q&cam=0,0.02,1,1.0,0.17,0.0" >/dev/null
"$S/shot.sh" w2 "$Q&cam=-1,0.02,0,1.0,0.17,-0.05" >/dev/null
"$S/shot.sh" w3 "$Q&cam=0,1,0.01,1.0,0.17,-0.05" >/dev/null
"$S/shot.sh" w4 "$Q&cam=0,0.02,-1,1.0,0.17,0.0" >/dev/null
python - "$1" <<'PYEOF'
import sys
from PIL import Image
S="C:/Users/김진호/AppData/Local/Temp/claude/509de25a1354e886/cc540f47-bc0f-46a8-92ef-8666172c86a7/scratchpad/"
crops={'w1':(450,100,850,720),'w2':(200,100,1100,720),'w3':(450,100,850,720),'w4':(450,100,850,720)}
ims=[Image.open(S+n+'.png').crop(c) for n,c in crops.items()]
W=sum(i.width for i in ims); sheet=Image.new('RGB',(W,620)); x=0
for im in ims: sheet.paste(im,(x,0)); x+=im.width
sheet.save(S+sys.argv[1]+'.png')
PYEOF
