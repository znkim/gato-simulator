import sys
from PIL import Image
S="C:/Users/김진호/AppData/Local/Temp/claude/509de25a1354e886/cc540f47-bc0f-46a8-92ef-8666172c86a7/scratchpad/"
out=sys.argv[1]; names=sys.argv[2:]
W,H=680,430
cols=3; rows=(len(names)+cols-1)//cols
sheet=Image.new('RGB',(W*cols,H*rows))
for i,n in enumerate(names):
    sheet.paste(Image.open(S+n+'.png').resize((W,H)),((i%cols)*W,(i//cols)*H))
sheet.save(S+out+'.png')
