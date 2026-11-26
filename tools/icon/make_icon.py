"""Writes app/store/icon.png: Even Hub store icon (24x24, RGBA, #F4F4F4 or transparent, 2x2 blocks)."""
import struct, zlib, sys
GRID = """
############
#..........#
#..........#
#.########.#
#.########.#
#..........#
#..........#
##........##
.##......##.
..##....##..
...##..##...
....####....
""".split()
assert len(GRID) == 12 and all(len(r) == 12 for r in GRID)
ON, OFF = b'\xf4\xf4\xf4\xff', b'\x00\x00\x00\x00'
rows = []
for r in GRID:
    line = b''.join((ON if c == '#' else OFF) * 2 for c in r)
    rows += [b'\x00' + line] * 2
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 24, 24, 8, 6, 0, 0, 0)) \
    + chunk(b'IDAT', zlib.compress(b''.join(rows))) + chunk(b'IEND', b'')
open(sys.argv[1] if len(sys.argv) > 1 else 'app/store/icon.png', 'wb').write(png)
