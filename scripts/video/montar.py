# Monta o vídeo de divulgação (Reels 1080x1920, 30 fps) a partir das telas gravadas e da narração.
# Uso: python3 montar.py <pacote> <saida.mp4> [--quadros N...]  (--quadros só desenha esses instantes em PNG)
import json, math, os, shutil, subprocess, sys, wave
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PKG, OUT = sys.argv[1], sys.argv[2]
W, H, FPS = 1080, 1920, 30
BG = (10, 11, 13)
LIME = (198, 255, 61)
WHITE = (245, 246, 248)
DIM = (170, 176, 186)
FONT_B = '/usr/share/fonts/opentype/inter/InterDisplay-ExtraBold.otf'
FONT_K = '/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'
FONT_S = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'
font = lambda p, s: ImageFont.truetype(p, s)

man = json.load(open(f'{PKG}/audio/manifesto.json', encoding='utf-8'))
dur = [m['dur'] for m in man]
tela = lambda n: Image.open(f'{PKG}/telas/{n}.jpg').convert('RGB')

# ---------- telas tratadas (nada de dado real/ convite válido no vídeo) ----------
def prepara(nome):
    im = tela(nome)
    d = ImageDraw.Draw(im)
    if nome == '07-equipes':   # tira a linha que mostra quem é o Adm Master
        d.rectangle((30, 2025, 1050, 2140), fill=(10, 11, 13))
        # equipe de demonstração com nome neutro (o vídeo não fala de rolê nenhum)
        d.rectangle((82, 368, 312, 428), fill=(31, 37, 23))
        d.text((195, 398), 'Turbo 22', font=font(FONT_B, 32), fill=(198, 255, 61), anchor='mm')
        d.rectangle((270, 522, 900, 590), fill=(22, 23, 27))
        d.text((278, 556), 'Turbo 22', font=font(FONT_B, 46), fill=(240, 242, 245), anchor='lm')
        d.ellipse((112, 546, 222, 656), fill=(28, 32, 35))
        d.text((167, 601), 'T', font=font(FONT_B, 50), fill=(200, 206, 218), anchor='mm')
    if nome == '11-modo-evento':  # QR e código borrados (o convite da gravação não vale)
        box = (51, 251, 1026, 1090)
        reg = im.crop(box).resize((24, 21), Image.BILINEAR).resize((box[2] - box[0], box[3] - box[1]), Image.NEAREST)
        reg = reg.filter(ImageFilter.GaussianBlur(10))
        im.paste(reg, box[:2])
        d.rounded_rectangle((300, 600, 780, 740), 36, fill=(10, 11, 13))
        f = font(FONT_B, 54)
        t = 'SEU CONVITE'
        d.text((540, 670), t, font=f, fill=LIME, anchor='mm')
    return im

# ---------- fundo ----------
def fundo():
    bg = Image.new('RGB', (W, H), BG)
    glow = Image.new('RGB', (W, H), BG)
    g = ImageDraw.Draw(glow)
    g.ellipse((-420, -380, 640, 560), fill=(40, 58, 12))
    g.ellipse((560, 1260, 1500, 2200), fill=(34, 20, 62))
    return Image.blend(bg, glow.filter(ImageFilter.GaussianBlur(160)), 0.9)
BGIMG = fundo()

# ---------- celular ----------
PW = 640; PH = round(PW * 2400 / 1080); PX = (W - PW) // 2; PY = 500; R = 56
mask_tela = Image.new('L', (PW, PH), 0); ImageDraw.Draw(mask_tela).rounded_rectangle((0, 0, PW - 1, PH - 1), R, fill=255)
moldura = Image.new('RGBA', (PW + 24, PH + 24), (0, 0, 0, 0))
ImageDraw.Draw(moldura).rounded_rectangle((0, 0, PW + 23, PH + 23), R + 12, fill=(36, 39, 46, 255))
ImageDraw.Draw(moldura).rounded_rectangle((3, 3, PW + 20, PH + 20), R + 9, outline=(70, 75, 86, 255), width=2)
sombra = Image.new('RGBA', (PW + 200, PH + 200), (0, 0, 0, 0))
ImageDraw.Draw(sombra).rounded_rectangle((100, 120, PW + 100, PH + 110), R, fill=(0, 0, 0, 200))
sombra = sombra.filter(ImageFilter.GaussianBlur(40))

def ease(x): x = max(0.0, min(1.0, x)); return 1 - (1 - x) ** 3

def tela_zoom(im_big, z, fx, fy):
    """Recorta de im_big a janela do zoom z (1 = tela inteira) em volta do foco (fx, fy em fração)."""
    bw, bh = im_big.size
    ww, wh = bw / z, bh / z
    cx = min(max(fx * bw, ww / 2), bw - ww / 2); cy = min(max(fy * bh, wh / 2), bh - wh / 2)
    box = (max(0.0, cx - ww / 2), max(0.0, cy - wh / 2), min(bw, cx + ww / 2), min(bh, cy + wh / 2))
    return im_big.resize((PW, PH), Image.BILINEAR, box=box)

def celular(frame, im_big, t, total, fx, fy, entrada=True):
    a = ease(t / 0.45) if entrada else 1.0
    dy = round((1 - a) * 90)
    z = 1.0 + 0.10 * (t / max(total, 0.01))
    scr = tela_zoom(im_big, z, fx, fy)
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    lay.alpha_composite(sombra, (PX - 100, PY - 100 + dy))
    lay.alpha_composite(moldura, (PX - 12, PY - 12 + dy))
    lay.paste(scr, (PX, PY + dy), mask_tela)
    if a < 1:
        r, g, b, al = lay.split(); al = al.point(lambda v: int(v * a)); lay = Image.merge('RGBA', (r, g, b, al))
    frame.alpha_composite(lay)

# ---------- texto com palavras em destaque (*assim*) ----------
def palavras(txt):
    out, on = [], False
    for parte in txt.split('*'):
        for w in parte.split():
            out.append((w, on))
        on = not on
    return out

def quebra(txt, f, maxw):
    ws, linhas, cur = palavras(txt), [], []
    sp = f.getlength(' ')
    for w in ws:
        test = cur + [w]
        if cur and sum(f.getlength(x[0]) for x in test) + sp * (len(test) - 1) > maxw:
            linhas.append(cur); cur = [w]
        else:
            cur = test
    if cur: linhas.append(cur)
    return linhas

def texto(d, txt, f, y, maxw=960, cor=WHITE, dest=LIME, lh=1.14, alpha=255, centro=False):
    sp = f.getlength(' ')
    for ln in quebra(txt, f, maxw):
        lw = sum(f.getlength(w) for w, _ in ln) + sp * (len(ln) - 1)
        x = (W - lw) / 2 if centro else 60
        for w, on in ln:
            c = dest if on else cor
            d.text((x, y), w, font=f, fill=c + (alpha,))
            x += f.getlength(w) + sp
        y += f.size * lh
    return y

def chip(d, txt, y, alpha=255):
    f = font(FONT_S, 30)
    tw = f.getlength(txt)
    d.rounded_rectangle((60, y, 60 + tw + 44, y + 54), 27, fill=(198, 255, 61, int(alpha * 0.14)), outline=LIME + (alpha,), width=2)
    d.text((82, y + 27), txt, font=f, fill=LIME + (alpha,), anchor='lm')

# ---------- cenas ----------
GAP = 0.45
CENAS = [
    dict(fala=1, telas=['02-mapa'], foco=[(0.5, 0.42)], chip='A GALERA NO MAPA',
         txt='O GPS feito pra quem curte carro, *modificado ou original.*'),
    dict(fala=2, telas=['04-navegando'], foco=[(0.5, 0.35)], chip='ROTA QUE CONHECE SEU CARRO',
         txt='Ele conhece o seu carro e avisa *lombada, valeta e radar* antes de você chegar.'),
    dict(fala=3, telas=['06-garagem'], foco=[(0.5, 0.42)], chip='GARAGEM 3D',
         txt='Monte o seu carro na garagem, *em 3D,* do jeito que ele é.'),
    dict(fala=4, telas=['03-roteiro', '05-roteiro-waze'], foco=[(0.5, 0.12), (0.5, 0.78)], chip='VÁRIAS PARADAS',
         txt='Monte um roteiro com várias paradas. E se quiser, abre no *Waze* ou no *Google Maps.*'),
    dict(fala=5, telas=['07-equipes', '02-mapa'], foco=[(0.5, 0.3), (0.62, 0.5)], chip='SUA EQUIPE',
         txt='Veja a sua *equipe* no mapa, combine os *eventos* e role em *comboio.*'),
    dict(fala=6, telas=['08-menu-sos', '09-sos'], foco=[(0.3, 0.25), (0.5, 0.35)], chip='SOS',
         txt='E se der problema na estrada, o *SOS* chama a sua equipe na hora.'),
    dict(fala=7, telas=['01-entrar'], foco=[(0.5, 0.3)], chip='SÓ COM CONVITE',
         txt='A entrada é *só por convite.*'),
]
cache = {}
def big(n):
    if n not in cache:
        cache[n] = prepara(n).resize((round(PW * 1.12), round(PH * 1.12)), Image.LANCZOS)
    return cache[n]

LOGO = tela('01-entrar').crop((40, 30, 650, 168))  # ícone + "MARCHA GPS / Carros modificados e originais"
_h = tela('01-entrar').crop((0, 175, 1080, 640))  # só os carros: sem o logo e sem o "Entrar" da tela
HERO = _h.resize((1080, 680), Image.LANCZOS, box=(200, 0, 200 + _h.height * 1080 / 680, _h.height))  # mesmo formato, sem esticar
# logo sem a caixa escura atrás: o que é quase preto vira transparente
_l = LOGO.convert('RGBA'); _px = _l.load()
for yy in range(_l.height):
    for xx in range(_l.width):
        r_, g_, b_, _a = _px[xx, yy]; m_ = max(r_, g_, b_)
        _px[xx, yy] = (r_, g_, b_, 0 if m_ < 28 else (255 if m_ > 70 else int((m_ - 28) / 42 * 255)))
LOGO = _l

def cena_intro(t, total):
    fr = BGIMG.convert('RGBA')
    hero = HERO.resize((1080 * 1, 680), Image.LANCZOS)
    a = ease(t / 0.6)
    z = 1.0 + 0.06 * t / total
    hz = hero.resize((round(1080 * z), round(680 * z)), Image.BILINEAR)
    hz = hz.crop(((hz.width - 1080) // 2, (hz.height - 680) // 2, (hz.width - 1080) // 2 + 1080, (hz.height - 680) // 2 + 680))
    # mostra os carros grandes no meio da tela
    car = hz.resize((1620, 1020), Image.LANCZOS).crop((270, 0, 1350, 1020))
    m = Image.new('L', car.size, 0); md = ImageDraw.Draw(m)
    for i in range(1020):
        v = 255 if 280 < i < 820 else (int(255 * (i / 280) ** 1.5) if i <= 280 else int(255 * (1020 - i) / 200))
        md.line((0, i, 1080, i), fill=max(0, min(255, v)))
    fr.paste(car, (0, 430), m)
    al = int(255 * a)
    fr.alpha_composite(LOGO.resize((LOGO.width * 3 // 2, LOGO.height * 3 // 2), Image.LANCZOS), (W // 2 - LOGO.width * 3 // 4, 230))
    camada(fr, lambda d: texto(d, 'Chegou o *Marcha GPS.*', font(FONT_K, 96), 1460, alpha=al, centro=True))
    return fr

def cena_final(t, total, t_f9):
    fr = BGIMG.convert('RGBA')
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    hero = HERO.resize((1080, 680), Image.LANCZOS)
    dim = Image.blend(Image.new('RGB', hero.size, BG), hero, 0.55)
    m = Image.new('L', hero.size, 0); md = ImageDraw.Draw(m)
    for i in range(680): md.line((0, i, 1080, i), fill=int(255 * min(1, (680 - i) / 260, (i / 200) ** 1.5)))
    fr.paste(dim, (0, 230), m)
    fr.alpha_composite(LOGO, (W // 2 - LOGO.width // 2, 150))
    a1 = ease((t - 0.1) / 0.5)
    texto(d, 'ACESSO', font(FONT_K, 150), 760, cor=LIME, alpha=int(255 * a1), centro=True, lh=1.0)
    texto(d, 'ANTECIPADO', font(FONT_K, 150), 905, cor=LIME, alpha=int(255 * a1), centro=True, lh=1.0)
    a2 = ease((t - 0.8) / 0.5)
    texto(d, 'pros membros · *sexta, 04/12*', font(FONT_B, 60), 1080, alpha=int(255 * a2), centro=True)
    passos = [(1.6, '1', 'Siga *@marcha_gps*'), (3.2, '2', 'Reposte este vídeo'), (t_f9, '3', 'Chama no *direct*')]
    y = 1220
    for t0, n, s in passos:
        a = ease((t - t0) / 0.4)
        if a <= 0: y += 112; continue
        al = int(255 * a); dx = int((1 - a) * 40)
        d.rounded_rectangle((150 + dx, y, 930 + dx, y + 92), 46, fill=(24, 27, 32, al), outline=(60, 66, 78, al), width=2)
        d.ellipse((168 + dx, y + 14, 232 + dx, y + 78), fill=LIME + (al,))
        d.text((200 + dx, y + 46), n, font=font(FONT_K, 40), fill=(11, 13, 8, al), anchor='mm')
        f = font(FONT_B, 46); x = 262 + dx
        for w, on in palavras(s):
            d.text((x, y + 46), w, font=f, fill=(LIME if on else WHITE) + (al,), anchor='lm'); x += f.getlength(w + ' ')
        y += 112
    fr.alpha_composite(ov)
    return fr

def camada(fr, desenha):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); desenha(ImageDraw.Draw(ov)); fr.alpha_composite(ov)

def cena_tela(c, t, total):
    fr = BGIMG.convert('RGBA')
    a = ease(t / 0.35)
    camada(fr, lambda d: (chip(d, c['chip'], 168, alpha=int(255 * a)),
                          texto(d, c['txt'], font(FONT_B, 58), 246 + int((1 - a) * 24), alpha=int(255 * a))))
    n = len(c['telas'])
    if n == 1:
        celular(fr, big(c['telas'][0]), t, total, *c['foco'][0])
    else:
        meio = total * 0.48
        k = 0 if t < meio else 1
        tt = t if k == 0 else t - meio
        tot = meio if k == 0 else total - meio
        celular(fr, big(c['telas'][k]), tt, tot, *c['foco'][k], entrada=(k == 0))
        if k == 1 and tt < 0.3:   # cruzamento rápido entre as duas telas
            prev = BGIMG.convert('RGBA')
            camada(prev, lambda dp: (chip(dp, c['chip'], 168), texto(dp, c['txt'], font(FONT_B, 58), 246)))
            celular(prev, big(c['telas'][0]), meio, meio, *c['foco'][0], entrada=False)
            fr = Image.blend(prev, fr, tt / 0.3)
    return fr

# ---------- linha do tempo ----------
LEAD = 0.25
segs = []  # (nome, duração, func(t), falas [(idx, início dentro da cena)])
segs.append(('c00', dur[0] + LEAD + 0.7, lambda t, T: cena_intro(t, T), [(0, LEAD)]))
for i, c in enumerate(CENAS):
    T = dur[c['fala']] + LEAD + GAP
    segs.append((f'c{i + 1:02d}', T, (lambda c: (lambda t, T: cena_tela(c, t, T)))(c), [(c['fala'], LEAD)]))
t9 = LEAD + dur[8] + 0.35
Tf = t9 + dur[9] + 1.8
segs.append(('c99', Tf, lambda t, T: cena_final(t, T, t9), [(8, LEAD), (9, t9)]))

if '--quadros' in sys.argv:
    k = sys.argv.index('--quadros')
    for spec in sys.argv[k + 1:]:
        nome, tt = spec.split('@'); tt = float(tt)
        s = next(s for s in segs if s[0] == nome)
        s[2](tt, s[1]).convert('RGB').save(f'/tmp/quadro_{nome}_{tt}.png')
        print('quadro', nome, tt)
    sys.exit(0)

tmp = '/tmp/cenas'; os.makedirs(tmp, exist_ok=True)
lista = []
for nome, T, fn, _ in segs:
    nfr = round(T * FPS)
    dst = f'{tmp}/{nome}.mp4'; part = f'{tmp}/{nome}.part.mp4'
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), part], stdin=subprocess.PIPE)
    for i in range(nfr):
        p.stdin.write(fn(i / FPS, T).convert('RGB').tobytes())
    p.stdin.close()
    if p.wait() != 0: sys.exit(f'falhou {nome}')
    os.replace(part, dst); lista.append(dst)
    print('cena', nome, round(T, 2), 's', flush=True)

# ---------- áudio: falas nos instantes certos ----------
rate = 22050
total = sum(round(T * FPS) for _, T, _, _ in segs) / FPS
buf = bytearray(int(total * rate) * 2)
t0 = 0.0
for nome, T, _, falas in segs:
    for idx, off in falas:
        with wave.open(f'{PKG}/audio/{man[idx]["arquivo"]}') as w:
            assert w.getframerate() == rate and w.getsampwidth() == 2 and w.getnchannels() == 1
            pcm = w.readframes(w.getnframes())
        pos = int((t0 + off) * rate) * 2
        buf[pos:pos + len(pcm)] = pcm[:max(0, len(buf) - pos)]
    t0 += round(T * FPS) / FPS
with wave.open('/tmp/narracao.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(bytes(buf))

open(f'{tmp}/lista.txt', 'w').write(''.join(f"file '{f}'\n" for f in lista))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{tmp}/lista.txt', '-c', 'copy', f'{tmp}/video.mp4'], check=True)
part = OUT + '.part.mp4'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{tmp}/video.mp4', '-i', '/tmp/narracao.wav', '-map', '0:v', '-map', '1:a',
                '-c:v', 'copy', '-af', 'aresample=48000,highpass=f=70,acompressor=threshold=-18dB:ratio=3:attack=5:release=80,loudnorm=I=-14:TP=-1.5:LRA=9',
                '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', part], check=True)
os.replace(part, OUT)
print('pronto', OUT, round(total, 2), 's')
