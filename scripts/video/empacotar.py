# Empacota uma pasta em imagens PNG (bytes nos pixels RGB) pra atravessar por captura de tela.
# Cabeçalho na 1a imagem: MGPK + tamanho (8 bytes) + sha256 (32). Cada página: 1080 x até 960 linhas.
import hashlib, io, math, os, sys, tarfile
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode='w:gz') as t: t.add(src, arcname='pacote')
data = buf.getvalue()
blob = b'MGPK' + len(data).to_bytes(8, 'big') + hashlib.sha256(data).digest() + data
W, H = 1080, 960
per = W * H * 3
os.makedirs(dst, exist_ok=True)
n = math.ceil(len(blob) / per)
for k in range(n):
    chunk = blob[k * per:(k + 1) * per]
    chunk += b'\0' * (per - len(chunk))
    Image.frombytes('RGB', (W, H), chunk).save(f'{dst}/p{k}.png')
html = ''.join(f'<p><a href="v{k}.html">p{k}</a></p>' for k in range(n))
open(f'{dst}/index.html', 'w').write(f'<html><body>{n} paginas, {len(data)} bytes, sha {hashlib.sha256(data).hexdigest()}{html}</body></html>')
for k in range(n):
    open(f'{dst}/v{k}.html', 'w').write(f'<html><body style="margin:0;background:#000"><img src="p{k}.png" style="display:block;image-rendering:pixelated"></body></html>')
print(n, 'paginas', len(data), 'bytes', hashlib.sha256(data).hexdigest())
