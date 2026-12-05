# Monta os 5 vídeos curtos (Reels 1080x1920, 30 fps) com as telas do app e a narração da voz Alex.
# Uso: python3 montar_curtos.py <pacote-telas> <pacote-audio> <curtos.json> <pasta-saida> [--quadros video@cena@t ...]
# Reaproveita o visual de montar.py (celular, fundo, textos, cartão final).
import json, os, subprocess, sys, wave

TELAS, AUDIO, CFG, OUTDIR = sys.argv[1:5]
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'montar.py'), encoding='utf-8').read()
_src = _src[:_src.index('# ---------- linha do tempo')]
_argv = sys.argv; sys.argv = ['montar.py', TELAS, '/dev/null']
exec(compile(_src, 'montar.py', 'exec'))
sys.argv = _argv

cfg = json.load(open(CFG, encoding='utf-8'))
man = json.load(open(f'{AUDIO}/manifesto.json'))
LEAD, GAP = 0.15, 0.3

def cena_cta(t, total, passos_t, c=None):
    c = c or {}
    titulo = c.get('titulo', ['ACESSO', 'ANTECIPADO']); sub = c.get('sub', 'pros membros · *sexta, 04/12*')
    passos_txt = c.get('passos_txt', ['Siga *@marcha_gps*', 'Reposte este vídeo', 'Chama no *direct*'])
    fr = BGIMG.convert('RGBA')
    hero = HERO.resize((1080, 680), Image.LANCZOS)
    dim = Image.blend(Image.new('RGB', hero.size, BG), hero, 0.55)
    m = Image.new('L', hero.size, 0); md = ImageDraw.Draw(m)
    for i in range(680): md.line((0, i, 1080, i), fill=int(255 * min(1, (680 - i) / 260, (i / 200) ** 1.5)))
    fr.paste(dim, (0, 230), m)
    fr.alpha_composite(LOGO, (W // 2 - LOGO.width // 2, 150))
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    a1 = ease(t / 0.4)
    texto(d, titulo[0], font(FONT_K, 150), 760, cor=LIME, alpha=int(255 * a1), centro=True, lh=1.0)
    texto(d, titulo[1], font(FONT_K, 150), 905, cor=LIME, alpha=int(255 * a1), centro=True, lh=1.0)
    a2 = ease((t - 0.5) / 0.4)
    texto(d, sub, font(FONT_B, 60), 1080, alpha=int(255 * a2), centro=True)
    y = 1220
    for t0, (n, s) in zip(passos_t, [(str(i + 1), x) for i, x in enumerate(passos_txt)]):
        a = ease((t - t0) / 0.35)
        if a > 0:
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

def segs_do(v):
    segs = []
    for i, c in enumerate(v['cenas']):
        nome = f"{v['nome']}-{i}"
        tl = c['tela'] if isinstance(c['tela'], list) else [c['tela']]
        fc = [tuple(f) for f in c['foco']] if isinstance(c['foco'][0], list) else [tuple(c['foco'])]
        cc = dict(telas=tl, foco=fc, chip=c['chip'], txt=c['txt'])
        an = f"{v['nome']}-{c.get('aud', i)}"  # "aud": usa a voz de outra cena (quando uma cena é tirada do vídeo)
        segs.append((nome, man[an] + LEAD + GAP, (lambda cc: (lambda t, T: cena_tela(cc, t, T)))(cc), [(an, LEAD)]))
    c = v.get('cta', {})  # vídeo pode trocar texto do cartão final e ficar sem voz nele ("mudo")
    dc = c.get('dur', man['cta']); pt = [LEAD + dc * p for p in c.get('passos', cfg['cta']['passos'])]
    segs.append(('cta', LEAD + dc + 1.4, lambda t, T: cena_cta(t, T, pt, c), [] if c.get('mudo') else [('cta', LEAD)]))
    return segs

if '--quadros' in sys.argv:
    for spec in sys.argv[sys.argv.index('--quadros') + 1:]:
        vn, k, tt = spec.split('@')
        v = next(v for v in cfg['videos'] if v['nome'] == vn)
        s = segs_do(v)[int(k)]
        s[2](float(tt), s[1]).convert('RGB').save(f'/tmp/q_{vn}_{k}_{tt}.png'); print('quadro', spec)
    sys.exit(0)

os.makedirs(OUTDIR, exist_ok=True)
SO = sys.argv[sys.argv.index('--so') + 1] if '--so' in sys.argv else None
for v in cfg['videos']:
    if SO and v['nome'] != SO: continue
    segs = segs_do(v)
    tmp = f'/tmp/curtos/{v["nome"]}'; os.makedirs(tmp, exist_ok=True)
    lista = []
    for nome, T, fn, _ in segs:
        nfr = round(T * FPS); dst = f'{tmp}/{nome}.mp4'; part = f'{tmp}/{nome}.part.mp4'
        p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                              '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), part], stdin=subprocess.PIPE)
        for i in range(nfr): p.stdin.write(fn(i / FPS, T).convert('RGB').tobytes())
        p.stdin.close()
        if p.wait() != 0: sys.exit(f'falhou {nome}')
        os.replace(part, dst); lista.append(dst)
    rate = 24000
    total = sum(round(T * FPS) for _, T, _, _ in segs) / FPS
    buf = bytearray(int(total * rate) * 2); t0 = 0.0
    for nome, T, _, falas in segs:
        for an, off in falas:
            with wave.open(f'{AUDIO}/{an}.wav') as w:
                assert w.getframerate() == rate and w.getsampwidth() == 2 and w.getnchannels() == 1
                pcm = w.readframes(w.getnframes())
            pos = int((t0 + off) * rate) * 2
            buf[pos:pos + len(pcm)] = pcm[:max(0, len(buf) - pos)]
        t0 += round(T * FPS) / FPS
    with wave.open(f'{tmp}/narracao.wav', 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(bytes(buf))
    open(f'{tmp}/lista.txt', 'w').write(''.join(f"file '{f}'\n" for f in lista))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{tmp}/lista.txt', '-c', 'copy', f'{tmp}/video.mp4'], check=True)
    out = f'{OUTDIR}/marcha-{v["nome"]}.mp4'; part = out + '.part.mp4'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{tmp}/video.mp4', '-i', f'{tmp}/narracao.wav', '-map', '0:v', '-map', '1:a',
                    '-c:v', 'copy', '-af', 'aresample=48000,highpass=f=70,acompressor=threshold=-18dB:ratio=3:attack=5:release=80,loudnorm=I=-14:TP=-1.5:LRA=9',
                    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', part], check=True)
    os.replace(part, out)
    print('pronto', out, round(total, 2), 's', flush=True)
