#!/usr/bin/env python3
"""Converts the Swift app's brush textures into 8-bit masks for paint-wasm.

Standard library only. Usage:
    python3 scripts/convert_textures.py ~/dc8/PaintForever/PaintForever/PaintForever/Assets.xcassets/Brush-Textures

Output: modules/paint-wasm/assets/<name>.mask, laid out as
    width (u16 LE), height (u16 LE), then width * height alpha bytes, rows top to bottom.

Textures taller than 80 px are box-filtered down to 80 px (brushes are at most
40 px thick, so the detail is not lost), which keeps the WASM small.

The mask follows Swift's TextureMaskUtils.drawBlend: (1 - luminance) * alpha,
normalized to the texture's own min..max, below 0.1 -> 0, above 0.9 -> 1.
"""
import struct
import sys
import zlib
from pathlib import Path

TEXTURES = {
    "crayon": "crayon-brush-texture.imageset/cryon-texture3.png",
    "oil": "oil-brush-texture.imageset/*.png",  # a screenshot name with a narrow no-break space
    "pencil": "pencil-brush-texture.imageset/pencil-brush-texture.png",
}


def read_png(path):
    data = Path(path).read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", path
    pos, idat, header = 8, b"", None
    while pos < len(data):
        length, kind = struct.unpack(">I4s", data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + length]
        if kind == b"IHDR":
            header = struct.unpack(">IIBBBBB", body)
        elif kind == b"IDAT":
            idat += body
        pos += 12 + length
    width, height, depth, color, _, _, interlace = header
    assert depth == 8 and interlace == 0, (path, header)
    channels = {6: 4, 2: 3, 0: 1, 4: 2}[color]
    raw = zlib.decompress(idat)
    stride = width * channels
    rows, prev = [], bytearray(stride)
    for y in range(height):
        start = y * (stride + 1)
        kind, line = raw[start], bytearray(raw[start + 1:start + 1 + stride])
        for i in range(stride):
            a = line[i - channels] if i >= channels else 0
            b = prev[i]
            c = prev[i - channels] if i >= channels else 0
            if kind == 1:
                line[i] = (line[i] + a) & 255
            elif kind == 2:
                line[i] = (line[i] + b) & 255
            elif kind == 3:
                line[i] = (line[i] + (a + b) // 2) & 255
            elif kind == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pred = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                line[i] = (line[i] + pred) & 255
        rows.append(line)
        prev = line
    return width, height, channels, rows


def mask(width, height, channels, rows):
    values = []
    for row in rows:
        for x in range(width):
            px = row[x * channels:(x + 1) * channels]
            if channels >= 3:
                r, g, b = px[0], px[1], px[2]
            else:
                r = g = b = px[0]
            a = px[-1] if channels in (2, 4) else 255
            lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255
            values.append((1 - lum) * a / 255)
    lo, hi = min(values), max(values)
    span = max(hi - lo, 0.1)
    out = bytearray()
    for v in values:
        m = (v - lo) / span
        m = 0.0 if m < 0.1 else (1.0 if m > 0.9 else m)
        out.append(round(m * 255))
    return out


MAX_HEIGHT = 80


def downscale(width, height, body):
    if height <= MAX_HEIGHT:
        return width, height, body
    factor = height / MAX_HEIGHT
    new_w, new_h = max(1, round(width / factor)), MAX_HEIGHT
    out = bytearray()
    for ny in range(new_h):
        y0, y1 = int(ny * factor), max(int((ny + 1) * factor), int(ny * factor) + 1)
        for nx in range(new_w):
            x0, x1 = int(nx * factor), max(int((nx + 1) * factor), int(nx * factor) + 1)
            total = count = 0
            for y in range(y0, min(y1, height)):
                row = y * width
                for x in range(x0, min(x1, width)):
                    total += body[row + x]
                    count += 1
            out.append(round(total / count))
    return new_w, new_h, out


# How much of its strongest column's ink a column needs to be kept. Only the
# oil texture is trimmed: it is one sample stroke with a blunt start and a
# long fade-out, which would show as dashes when tiled.
TRIM = {"oil": 0.85}

# The share of a texture's width that is cross-faded into its start.
OVERLAP = 0.25


def trim_weak_ends(width, height, body, threshold):
    """Crops the columns at either end whose ink (the mean over the middle
    half of the rows) is under `threshold` × the strongest column's."""
    rows = range(height // 4, height - height // 4)
    ink = [sum(body[y * width + x] for y in rows) / len(rows) for x in range(width)]
    limit = max(ink) * threshold
    keep = [x for x in range(width) if ink[x] >= limit]
    x0, x1 = keep[0], keep[-1] + 1
    out = bytearray()
    for y in range(height):
        out += body[y * width + x0 : y * width + x1]
    return x1 - x0, height, out


def make_seamless(width, height, body):
    """Makes the texture tile along the stroke without a seam.

    The brush repeats textures along the stroke. The source images are
    samples, not tiles, so their left and right edges differ, and every
    repeat would show as a bead or a dash. The last `OVERLAP` of the width
    is cross-faded into the first and then dropped, so the tile's end runs
    straight into its start."""
    k = max(1, int(width * OVERLAP))
    w = width - k
    out = bytearray()
    for y in range(height):
        row = body[y * width : (y + 1) * width]
        for x in range(w):
            if x < k:
                t = x / k
                out.append(round(row[x] * t + row[w + x] * (1 - t)))
            else:
                out.append(row[x])
    return w, height, out


def main():
    source = Path(sys.argv[1]).expanduser()
    target = Path(__file__).resolve().parent.parent / "modules/paint-wasm/assets"
    target.mkdir(parents=True, exist_ok=True)
    for name, rel in TEXTURES.items():
        path = next(source.glob(rel))
        width, height, channels, rows = read_png(path)
        body = mask(width, height, channels, rows)
        width, height, body = downscale(width, height, body)
        if name in TRIM:
            width, height, body = trim_weak_ends(width, height, body, TRIM[name])
        width, height, body = make_seamless(width, height, body)
        (target / f"{name}.mask").write_bytes(struct.pack("<HH", width, height) + body)
        print(f"{name}: {width}x{height}")


if __name__ == "__main__":
    main()
