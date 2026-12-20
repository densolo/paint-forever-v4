# Brush textures

`crayon.mask`, `oil.mask` and `pencil.mask` are the textures of the crayon,
oil brush and natural pencil brushes.

**Origin:** the source images were generated with ChatGPT for the earlier Swift
app (PaintForever, 2025). They are not taken from a stock site or another
product. A Google Lens reverse image search of all three (2026-12-20) found no
exact matches.

**Made by:** `scripts/convert_textures.py`, which reads the Swift app's PNGs,
trims them, makes them seamless and writes 8-bit masks (see the script for the
format). Rerun it to change them; never edit the masks by hand.

**License:** covered by the repository's MIT license, like the code.
