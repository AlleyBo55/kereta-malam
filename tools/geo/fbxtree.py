"""Read named nodes, properties and typed arrays from local Unreal binary FBX exports."""

import struct
import zlib
from types import SimpleNamespace

import numpy as np


def parse(path):
    with open(path, "rb") as f:
        return _read(f)


def _read(f):
    f.seek(23)
    version = struct.unpack("<I", f.read(4))[0]
    header = "<QQQB" if version >= 7500 else "<IIIB"

    def prop():
        t = f.read(1).decode()
        if t in "SR":
            v = f.read(struct.unpack("<I", f.read(4))[0])
            return v.decode("utf8", "ignore").split("\0")[0] if t == "S" else v
        if t in "fdilb":
            n, c, nbytes = struct.unpack("<III", f.read(12))
            raw = f.read(nbytes)
            if c:
                raw = zlib.decompress(raw)
            return np.frombuffer(
                raw, count=n, dtype={"i": "<i4", "l": "<i8", "f": "<f4", "d": "<f8", "b": "?"}[t]
            )
        typ = {"C": "?", "D": "d", "I": "i", "L": "q", "F": "f", "Y": "h"}[t]
        return struct.unpack("<" + typ, f.read(struct.calcsize("<" + typ)))[0]

    def children(end):
        nodes = []
        while f.tell() < end:
            stop, n, _total, length = struct.unpack(header, f.read(struct.calcsize(header)))
            if not stop:
                break
            name = f.read(length).decode()
            fields = [prop() for i in range(n)]
            kids = children(stop)
            assert f.tell() == stop
            nodes.append(
                SimpleNamespace(name=name, args=fields, children=kids, kv={k.name: k for k in kids})
            )
        return nodes

    return {n.name: n for n in children(1 << 31)}
