"""tools/raw-img içindeki ham görselleri 320x480 JPEG olarak img/cards'a yazar."""
import os, sys
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src, dst = os.path.join(root, 'tools', 'raw-img'), os.path.join(root, 'img', 'cards')
os.makedirs(dst, exist_ok=True)
keep = set(sys.argv[1:])
for f in os.listdir(dst):
    if keep and f not in keep:
        os.remove(os.path.join(dst, f))
n = 0
for f in sorted(os.listdir(src)):
    if keep and f not in keep:
        continue
    im = Image.open(os.path.join(src, f)).convert('RGB')
    w, h = im.size
    # 2:3 orana üstten hizalı kırp, sonra küçült
    th = min(h, int(w * 1.5)); tw = min(w, int(th / 1.5))
    left = (w - tw) // 2
    im = im.crop((left, 0, left + tw, th)).resize((320, 480), Image.LANCZOS)
    im.save(os.path.join(dst, f), 'JPEG', quality=80, optimize=True, progressive=True)
    n += 1
print('optimized', n)
