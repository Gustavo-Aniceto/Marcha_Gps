# Narração dos vídeos curtos com a voz Alex (Kokoro, pt-br). Gera audio/<video>-<n>.wav e audio/cta.wav + manifesto.
import json, sys, os, soundfile as sf
from kokoro_onnx import Kokoro
cfg = json.load(open(sys.argv[1], encoding='utf-8')); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
k = Kokoro('kokoro.onnx', 'voices.bin'); man = {}
def fala(nome, txt):
    a, sr = k.create(txt, voice='pm_alex', speed=1.12, lang='pt-br'); sf.write(f'{out}/{nome}.wav', a, sr, subtype='PCM_16')
    man[nome] = round(len(a) / sr, 3); print(nome, man[nome], flush=True)
fala('cta', cfg['cta']['fala'])
for v in cfg['videos']:
    for i, c in enumerate(v['cenas']): fala(f"{v['nome']}-{i}", c['fala'])
json.dump(man, open(f'{out}/manifesto.json', 'w'), indent=1)
