# Junta as capturas (PNG) de volta no arquivo original e confere o sha256.
import hashlib, io, sys, tarfile
from PIL import Image
pages, dst = sys.argv[2:], sys.argv[1]
raw = b''
for p in pages:
    im = Image.open(p).convert('RGB').crop((0, 0, 1080, 960))
    raw += im.tobytes()
assert raw[:4] == b'MGPK', 'cabecalho errado'
n = int.from_bytes(raw[4:12], 'big'); sha = raw[12:44]; data = raw[44:44 + n]
ok = hashlib.sha256(data).digest() == sha
print('bytes', n, 'sha ok' if ok else 'SHA ERRADO')
if ok: tarfile.open(fileobj=io.BytesIO(data), mode='r:gz').extractall(dst, filter='data')
