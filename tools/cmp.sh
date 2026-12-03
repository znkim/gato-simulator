#!/bin/bash
# usage: cmp.sh prefix  -> prefix-face.png, prefix-stand.png, prefix-sit.png (참고 이미지와 같은 배치)
S="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
B="age=1&ui=0&white=1&freeze=1&fov=8"
F="anim=rest&$B"
"$S/shot.sh" k1 "$F&cam=0,0,1,0.33,0.33,0.2" >/dev/null
"$S/shot.sh" k2 "$F&cam=0,1,0.01,0.33,0.33,0.2" >/dev/null
"$S/shot.sh" k3 "$F&cam=1,0,0,0.33,0.33,0.2" >/dev/null
for A in rest sit; do
Q="anim=$A&$B"
"$S/shot.sh" ${A}1 "$Q&cam=0,0.02,1,1.0,0.2,-0.05" >/dev/null
"$S/shot.sh" ${A}2 "$Q&cam=1,0.02,0,1.1,0.2,-0.12" >/dev/null
"$S/shot.sh" ${A}3 "$Q&cam=0,1,0.01,1.0,0.2,-0.05" >/dev/null
"$S/shot.sh" ${A}4 "$Q&cam=0,0.02,-1,1.0,0.2,-0.05" >/dev/null
done
python - "$S" "$1" <<'PYEOF'
import sys
from PIL import Image
S=sys.argv[1]+'/'; P=sys.argv[2]
def sheet(names,box,out):
    ims=[Image.open(S+n+'.png').crop(box) for n in names]
    w=sum(i.width for i in ims); sh=Image.new('RGB',(w,ims[0].height)); x=0
    for im in ims: sh.paste(im,(x,0)); x+=im.width
    sh.save(S+P+'-'+out+'.png')
sheet(['k1','k2','k3'],(300,60,1000,760),'face')
def body(a):
    ims=[Image.open(S+a+str(i)+'.png').crop((0,60,1300,760) if i==2 else (350,60,950,760)) for i in (1,2,3,4)]
    w=sum(i.width for i in ims); sh=Image.new('RGB',(w,700)); x=0
    for im in ims: sh.paste(im,(x,0)); x+=im.width
    sh.save(S+P+'-'+('stand' if a=='rest' else a)+'.png')
body('rest'); body('sit')
PYEOF
