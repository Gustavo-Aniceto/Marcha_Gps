# Vídeo de aviso: o acesso antecipado abre hoje (sexta, 04/12) por volta das 18h. Reels 1080x1920, 30 fps, sem voz
# (texto grande na tela; dá pra pôr música no Instagram). Só usa arte do próprio app (login-hero.jpg, ícone).
# Uso: python3 liberacao.py <saida.mp4> [--quadros t1 t2 ...]   (--quadros só salva esses instantes em PNG)
import math, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = __file__.rsplit('/scripts/', 1)[0]
OUT = sys.argv[1]
QUADROS = [float(x) for x in sys.argv[3:]] if len(sys.argv) > 2 and sys.argv[2] == '--quadros' else None
W, H, FPS = 1080, 1920, 30
DUR = 17.0
LIME = (198, 255, 61); WHITE = (245, 246, 248); DIM = (176, 182, 192); BG = (10, 11, 13)
F = '/usr/share/fonts/opentype/inter/'
font = lambda n, s: ImageFont.truetype(F + n, s)
BLACK, XBOLD, SEMI = 'InterDisplay-Black.otf', 'InterDisplay-ExtraBold.otf', 'Inter-SemiBold.otf'

def ease(x): x = max(0.0, min(1.0, x)); return 1 - (1 - x) ** 3
def back(x):  # passa um pouco do ponto e volta (entrada com mola)
    x = max(0.0, min(1.0, x)); c1 = 1.9; return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2

# ---------- fundo: a foto dos carros do app, cobrindo a tela, com zoom lento ----------
hero = Image.open(f'{ROOT}/app/assets/login-hero.jpg').convert('RGB')
sc = H * 1.18 / hero.height
BIG = hero.resize((round(hero.width * sc), round(hero.height * sc)), Image.LANCZOS)
SHADE = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(SHADE)
for y in range(H):  # escurece em cima e embaixo pra o texto ler bem
    a = 0.80 - 0.62 * min(1, abs(y - 980) / 760) ** 1.2 if False else None
    top = max(0, 1 - y / 760) ; bot = max(0, (y - 1000) / 920)
    sd.line((0, y, W, y), fill=(6, 7, 9, int(255 * min(0.93, 0.34 + 0.6 * max(top, bot) ** 0.8))))
ICON = Image.open(f'{ROOT}/docs/arte/icone-1024.png').convert('RGB').resize((132, 132), Image.LANCZOS)
_m = Image.new('L', (132, 132), 0); ImageDraw.Draw(_m).rounded_rectangle((0, 0, 131, 131), 30, fill=255)

def fundo(t):
    z = 1.0 + 0.10 * (t / DUR)
    bw, bh = BIG.size
    ww, wh = bw / 1.18 / z * (H / H), H / z * 1.0
    ww = W / z; wh = H / z
    cx = bw * 0.60 - 40 * (t / DUR) * 8; cy = bh * 0.50
    cx = min(max(cx, ww / 2), bw - ww / 2); cy = min(max(cy, wh / 2), bh - wh / 2)
    im = BIG.resize((W, H), Image.BILINEAR, box=(cx - ww / 2, cy - wh / 2, cx + ww / 2, cy + wh / 2)).convert('RGBA')
    im.alpha_composite(SHADE)
    return im

# ---------- texto ----------
def centro(d, txt, f, y, cor=WHITE, alpha=255, sombra=True):
    w = f.getlength(txt); x = (W - w) / 2
    if sombra: d.text((x + 0, y + 5), txt, font=f, fill=(0, 0, 0, int(alpha * 0.55)))
    d.text((x, y), txt, font=f, fill=cor + (alpha,))
    return y + f.size

def ajusta(nome, txt, s, maxw=960):
    while font(nome, s).getlength(txt) > maxw: s -= 4
    return font(nome, s)

def pilula(d, txt, y, f, alpha=255, cheio=True, pad=44, h=None):
    w = f.getlength(txt) + pad * 2; h = h or round(f.size * 1.55); x = (W - w) / 2
    if cheio:
        d.rounded_rectangle((x, y, x + w, y + h), h // 2, fill=LIME + (alpha,))
        d.text((W / 2, y + h / 2 + 2), txt, font=f, fill=BG + (alpha,), anchor='mm')
    else:
        d.rounded_rectangle((x, y, x + w, y + h), h // 2, fill=(14, 16, 12, int(alpha * 0.78)), outline=LIME + (alpha,), width=3)
        d.text((W / 2, y + h / 2 + 2), txt, font=f, fill=LIME + (alpha,), anchor='mm')

def marca(d, lay, alpha):
    lay.paste(ICON, (W // 2 - 66 - 150, 118), _m.point(lambda v: int(v * alpha / 255)))
    d.text((W // 2 - 66 - 150 + 132 + 26, 118 + 66), 'MARCHA GPS', font=font(BLACK, 54), fill=WHITE + (alpha,), anchor='lm')

# cena = (início, fim); cada uma entra subindo e some suavemente
CENAS = [(0.0, 3.6), (3.4, 8.0), (7.8, 12.6), (12.4, DUR)]
def vida(i, t):
    a, b = CENAS[i]
    ent = ease((t - a) / 0.45); sai = 1.0 if i == len(CENAS) - 1 else 1 - ease((t - (b - 0.35)) / 0.35)
    return ent * sai, (1 - ease((t - a) / 0.55)) * 70

def cena0(d, t):
    al, dy = vida(0, t)
    if al <= 0: return
    a = int(255 * al); dy = int(dy)
    f = font(BLACK, 168)
    centro(d, 'ACESSO', f, 760 + dy, LIME, a)
    centro(d, 'ANTECIPADO', ajusta(BLACK, 'ANTECIPADO', 168), 930 + dy, LIME, a)
    centro(d, 'está chegando', font(XBOLD, 72), 1150 + dy, WHITE, int(a * ease((t - 0.7) / 0.5)))

def cena1(d, t):
    al, dy = vida(1, t)
    if al <= 0: return
    a = int(255 * al); dy = int(dy); l = t - CENAS[1][0]
    centro(d, 'LIBERA', font(BLACK, 190), 640 + dy, WHITE, a)
    centro(d, 'HOJE', font(BLACK, 300), 820 + dy, LIME, int(a * ease((l - 0.15) / 0.4)))
    p = 1 + 0.04 * math.sin(l * 5.0) if l > 1.2 else 1.0
    s = round(150 * back((l - 0.6) / 0.6) * p)
    if s > 20:
        f = font(BLACK, s)
        pilula(d, 'às 18h', 1230 + dy, f, a, True, pad=int(s * 0.5))
    centro(d, 'por volta das 18 horas · sexta, 04/12', font(SEMI, 40), 1215 + 260 + dy, DIM, int(a * ease((l - 1.3) / 0.5)))

def cena2(d, t):
    al, dy = vida(2, t)
    if al <= 0: return
    a = int(255 * al); dy = int(dy); l = t - CENAS[2][0]
    centro(d, 'ENTRA E', font(BLACK, 120), 560 + dy, WHITE, a)
    centro(d, 'USA BASTANTE', ajusta(BLACK, 'USA BASTANTE', 150), 690 + dy, LIME, a)
    itens = ['Monte o seu carro na garagem', 'Trace rotas e avise lombada e radar', 'Veja a sua equipe no mapa']
    for i, s in enumerate(itens):
        k = ease((l - 0.5 - i * 0.5) / 0.45)
        if k <= 0: continue
        y = 960 + i * 150 + int((1 - k) * 50) + dy
        f = font(XBOLD, 46)
        while f.getlength(s) > 800: f = font(XBOLD, f.size - 2)
        w = f.getlength(s) + 150; x = (W - w) / 2; al2 = int(a * k)
        d.rounded_rectangle((x, y, x + w, y + 110), 55, fill=(14, 16, 12, int(al2 * 0.82)), outline=LIME + (al2,), width=3)
        d.ellipse((x + 28, y + 30, x + 80, y + 82), fill=LIME + (al2,))
        d.line((x + 41, y + 57, x + 50, y + 66, x + 68, y + 44), fill=BG + (al2,), width=7, joint='curve')
        d.text((x + 104, y + 57), s, font=f, fill=WHITE + (al2,), anchor='lm')

def cena3(d, t):
    al, dy = vida(3, t)
    if al <= 0: return
    a = int(255 * al); dy = int(dy); l = t - CENAS[3][0]
    centro(d, 'COMPARTILHA', ajusta(BLACK, 'COMPARTILHA', 168), 610 + dy, LIME, a)
    centro(d, 'com a rapaziada', ajusta(BLACK, 'com a rapaziada', 100), 800 + dy, WHITE, int(a * ease((l - 0.3) / 0.4)))
    k = ease((l - 0.9) / 0.5)
    if k > 0:
        centro(d, 'Marca o', font(XBOLD, 54), 1010 + dy, DIM, int(a * k))
        pilula(d, '@marcha_gps', 1090 + dy, ajusta(BLACK, '@marcha_gps', 96, 820), int(a * k), True, pad=50)
    k2 = ease((l - 1.8) / 0.5)
    if k2 > 0:
        pilula(d, 'marchagps.com.br', 1330 + dy, font(XBOLD, 58), int(a * k2), False, pad=44)
        centro(d, 'Carros modificados e originais', font(SEMI, 42), 1480 + dy, DIM, int(a * k2))

def quadro(t):
    fr = fundo(t)
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    marca(d, lay, 255)
    for c in (cena0, cena1, cena2, cena3): c(d, t)
    fr.alpha_composite(lay)
    # entrada/saída do vídeo (fade do preto no começo)
    if t < 0.35: fr = Image.blend(Image.new('RGBA', (W, H), BG + (255,)), fr, ease(t / 0.35))
    return fr.convert('RGB')

if QUADROS:
    for t in QUADROS:
        quadro(t).save(f'{OUT}_{t:05.2f}.png'); print('ok', t)
    sys.exit()

tmp = OUT + '.parte.mp4'
p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                      '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', str(DUR),
                      '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
                      '-c:a', 'aac', '-b:a', '96k', '-shortest', tmp], stdin=subprocess.PIPE)
for n in range(round(DUR * FPS)):
    p.stdin.write(quadro(n / FPS).tobytes())
p.stdin.close(); assert p.wait() == 0
import os; os.replace(tmp, OUT); print('pronto', OUT)
