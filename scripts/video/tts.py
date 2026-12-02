# Narração em português com o Piper (voz pt_BR faber). Uma frase por arquivo + duração (manifesto.json).
import json, subprocess, sys, wave, os
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
frases = json.load(open(sys.argv[2], encoding='utf-8'))
man = []
for i, f in enumerate(frases):
    wav = f'{out}/fala{i:02d}.wav'
    subprocess.run(['piper', '--model', sys.argv[3], '--output_file', wav, '--length_scale', '0.92', '--sentence_silence', '0.1'],
                   input=f.encode('utf-8'), check=True)
    with wave.open(wav) as w: d = w.getnframes() / w.getframerate()
    man.append({'i': i, 'texto': f, 'dur': round(d, 3), 'arquivo': os.path.basename(wav)})
json.dump(man, open(f'{out}/manifesto.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(sum(m['dur'] for m in man), 's no total')
