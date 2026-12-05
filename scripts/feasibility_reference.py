"""Isolated reference experiments; not production or pinned JS integration."""
import fitz
import os
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag

n = 0
for rot in (0, 90, 180, 270):
    for box in ((0, 0, 612, 792), (20, 30, 570, 730)):
        for zoom in (.5, 1, 1.5, 2, 3):
            with fitz.open() as doc:
                page = doc.new_page(width=612, height=792)
                page.set_cropbox(fitz.Rect(*box))
                page.set_rotation(rot)
                matrix = page.rotation_matrix * fitz.Matrix(zoom, zoom)
                for x, y in ((10, 10), (100, 200), (300, 400), (500, 600)):
                    back = fitz.Point(x, y) * matrix * ~matrix
                    assert abs(back.x-x) < .001 and abs(back.y-y) < .001
                    n += 1
print(f'PDF reference round trips: {n} PASS')
aes = AESGCM(AESGCM.generate_key(bit_length=256))
nonce = os.urandom(12)
aad = b'v1|synthetic-notification|synthetic-grant|INVITATION|1'
raw = b'synthetic-token'
ct = aes.encrypt(nonce, raw, aad)
assert aes.decrypt(nonce, ct, aad) == raw
for nn, cc, aa in ((nonce, ct[:-1]+bytes([ct[-1]^1]), aad), (nonce, ct, aad+b'changed'), (os.urandom(12), ct, aad)):
    try:
        aes.decrypt(nn, cc, aa)
        raise AssertionError('accepted tamper')
    except InvalidTag:
        pass
print('AES-GCM roundtrip and three tamper cases PASS')
with TemporaryDirectory() as tmp:
    snap = {'A': {'accessible': True}, 'B': {'accessible': True}}
    ledger = Path(tmp) / 'purge.jsonl'
    with ledger.open('w') as stream:
        stream.write(json.dumps({'document': 'A', 'generation': 1})+'\n')
        stream.flush()
        os.fsync(stream.fileno())
    def restore():
        state = json.loads(json.dumps(snap))
        if not ledger.exists():
            raise RuntimeError('missing ledger')
        for line in ledger.read_text().splitlines():
            state[json.loads(line)['document']]['accessible'] = False
        return state
    assert restore() == {'A': {'accessible': False}, 'B': {'accessible': True}}
    assert restore() == restore()
    ledger.unlink()
    try:
        restore()
        raise AssertionError('opened without ledger')
    except RuntimeError:
        pass
print('Recovery reference model: replay, idempotence, missing ledger PASS')
