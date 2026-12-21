"""One offline semantic ranking request. Only return the selected option index."""
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
sys.path.insert(0, str(root / 'coach-deps'))
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

model = root / 'exam-coach'
tokenizer = Tokenizer.from_file(str(model / 'tokenizer.json'))
tokenizer.enable_truncation(max_length=128)
tokenizer.enable_padding(pad_id=1, pad_token='<pad>')
texts = json.load(sys.stdin)

session_options = ort.SessionOptions()
session_options.intra_op_num_threads = 2
session_options.inter_op_num_threads = 1
session_options.enable_cpu_mem_arena = False
sess = ort.InferenceSession(str(model / 'model_quantized.onnx'), sess_options=session_options, providers=['CPUExecutionProvider'])
def choose(group):
    batch = tokenizer.encode_batch(group)
    data = {key: np.asarray([getattr(v, attr) for v in batch], dtype=np.int64)
            for key, attr in [('input_ids', 'ids'), ('attention_mask', 'attention_mask'), ('token_type_ids', 'type_ids')]}
    tokens = sess.run(None, {k.name: data[k.name] for k in sess.get_inputs()})[0]
    mask = data['attention_mask'][:, :, None].astype(np.float32)
    vectors = (tokens * mask).sum(axis=1) / mask.sum(axis=1)
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True).clip(1e-9)
    scores = vectors[1:] @ vectors[0]
    if np.isfinite(scores).all():
        return int(np.argmax(scores))
    return -1

print(json.dumps([choose(group) for group in texts] if isinstance(texts[0], list) else choose(texts)))
