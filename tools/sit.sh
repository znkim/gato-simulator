#!/bin/bash
S="C:/Users/김진호/AppData/Local/Temp/claude/509de25a1354e886/cc540f47-bc0f-46a8-92ef-8666172c86a7/scratchpad"
Q="anim=sit&age=1&ui=0&white=1&freeze=1"
"$S/shot.sh" y1 "$Q&cam=0,0.02,1,0.9,0.2,-0.05" >/dev/null
"$S/shot.sh" y2 "$Q&cam=-1,0.02,0,0.9,0.2,-0.1" >/dev/null
"$S/shot.sh" y3 "$Q&cam=0,1,0.01,0.9,0.2,-0.1" >/dev/null
"$S/shot.sh" y4 "$Q&cam=0,0.02,-1,0.9,0.2,-0.05" >/dev/null
python - "$1" <<'PYEOF'
import sys
from PIL import Image
S="C:/Users/김진호/AppData/Local/Temp/claude/509de25a1354e886/cc540f47-bc0f-46a8-92ef-8666172c86a7/scratchpad/"
ims=[Image.open(S+n+'.png').crop((350,60,950,720)) for n in ['y1','y2','y3','y4']]
sheet=Image.new('RGB',(2400,660))
for i,im in enumerate(ims): sheet.paste(im,(i*600,0))
sheet.save(S+sys.argv[1]+'.png')
PYEOF
