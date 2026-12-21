"""Optional download for the local QA preview. No student data in this process."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

base = 'https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900/'
files = {
    'onnx/model_quantized.onnx': '66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc',
    'tokenizer.json': 'b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441',
}
target = Path('.local/exam-coach')
target.mkdir(parents=True, exist_ok=True)
for name, expected in files.items():
    path = target / Path(name).name
    if path.exists() and sha256(path.read_bytes()).hexdigest() == expected:
        continue
    temp = path.with_suffix('.download')
    digest = sha256()
    with urlopen(base + name, timeout=90) as res, temp.open('wb') as file:
        while chunk := res.read(1 << 20):
            digest.update(chunk)
            file.write(chunk)
    if digest.hexdigest() != expected:
        raise ValueError('Wrong checksum for ' + name)
    temp.replace(path)
    print('OK', name)
