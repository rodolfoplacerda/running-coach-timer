"""Gera os ícones PNG da app (sem dependências externas)."""
import math
import struct
import zlib
from pathlib import Path

BG = (11, 13, 16)
GREEN = (57, 255, 20)
GREY = (60, 68, 78)


def png(path, size, draw):
    ss = 3  # supersampling
    S = size * ss
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            acc = [0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    c = draw((x * ss + sx + 0.5) / S, (y * ss + sy + 0.5) / S)
                    acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]
            n = ss * ss
            row += bytes([acc[0] // n, acc[1] // n, acc[2] // n])
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    Path(path).write_bytes(data)


def draw(u, v):
    cx, cy = 0.5, 0.54
    dx, dy = u - cx, v - cy
    r = math.hypot(dx, dy)
    ang = math.atan2(dx, -dy)  # 0 = topo, sentido horário
    # coroa do cronómetro
    if abs(u - 0.5) < 0.045 and 0.12 < v < 0.2:
        return GREEN
    if abs(u - 0.5) < 0.1 and 0.1 < v < 0.135:
        return GREEN
    # anel: arco verde de 0 a 270º, resto cinzento
    if 0.27 < r < 0.33:
        a = ang if ang >= 0 else ang + 2 * math.pi
        return GREEN if a < 1.5 * math.pi else GREY
    # ponteiro
    if r < 0.24:
        # ponteiro a apontar para ~ 45º
        t = math.radians(45)
        px, py = math.sin(t), -math.cos(t)
        proj = dx * px + dy * py
        perp = abs(dx * py - dy * px)
        if 0 <= proj < 0.2 and perp < 0.022:
            return (255, 255, 255)
        if r < 0.035:
            return (255, 255, 255)
    return BG


out = Path(__file__).resolve().parent.parent / "icons"
out.mkdir(exist_ok=True)
png(out / "icon-192.png", 192, draw)
png(out / "icon-512.png", 512, draw)
png(out / "apple-touch-icon.png", 180, draw)
print("ok")
