# Narração do vídeo novo da garagem com a voz Alex (Kokoro, pt-br). Uso: python3 tts_novo.py curtos.json saida video-nome
import json, sys, os, soundfile as sf
from kokoro_onnx import Kokoro
cfg = json.load(open(sys.argv[1], encoding='utf-8')); out = sys.argv[2]; alvo = sys.argv[3]; os.makedirs(out, exist_ok=True)
k = Kokoro('kokoro.onnx', 'voices.bin'); man = {}
def fala(nome, txt):
    a, sr = k.create(txt, voice='pm_alex', speed=1.12, lang='pt-br'); sf.write(f'{out}/{nome}.wav', a, sr, subtype='PCM_16')
    man[nome] = round(len(a) / sr, 3); print(nome, man[nome], flush=True)
fala('cta', cfg['cta']['fala'])
for v in cfg['videos']:
    if v['nome'] != alvo: continue
    for i, c in enumerate(v['cenas']): fala(f"{v['nome']}-{i}", c['fala'])
json.dump(man, open(f'{out}/manifesto.json', 'w'), indent=1)
