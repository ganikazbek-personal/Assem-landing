#!/usr/bin/env python3
"""
Brings a folder of full-size pictures (a camera's 25 MP JPEGs, 3 MB render PNGs) into a
project: each is turned upright, converted to sRGB, shrunk to 1600px on its long side and
saved as NN.jpg without its EXIF (camera, date, place). They are numbered in file-name
order, numbers counted as numbers ("9.png" before "10.png"), with a file whose name says
"cover" first.

    python3 scripts/import-photos.py "<folder>" projects/<slug>        # a new project's renders
    python3 scripts/import-photos.py "<folder>" projects/amore/live    # a photo shoot
    python3 scripts/make-variants.py && node scripts/build-projects.mjs

projects/<slug>/live/ holds a project's interior photo shoot, shown on its page above the
renders. Refuses to write into a folder that already has photos: pass --append to add
these after the last one, or --replace to start it over.
"""
import glob
import io
import os
import re
import sys
from PIL import Image, ImageCms, ImageOps

LONG_SIDE = 1600
args = [a for a in sys.argv[1:] if not a.startswith('--')]
if len(args) != 2:
    sys.exit(__doc__)
src, dst = args

def order(f):
    name = os.path.basename(f).lower()
    return ('cover' not in name, [int(t) if t.isdigit() else t for t in re.split(r'(\d+)', name)])

files = sorted((f for f in glob.glob(os.path.join(src, '*')) if f.lower().endswith(('.jpg', '.jpeg', '.png', '.tif', '.tiff'))), key=order)
if not files:
    sys.exit(f'no photos in {src}')
old = [f for f in glob.glob(os.path.join(dst, '*.jpg')) if os.path.basename(f)[:-4].isdigit()]
append = '--append' in sys.argv
if old and not append and '--replace' not in sys.argv:
    sys.exit(f'{dst} already has {len(old)} photos; pass --append to add after them, or --replace to start it over')
os.makedirs(dst, exist_ok=True)
start = max((int(os.path.basename(f)[:-4]) for f in old), default=0) + 1 if append else 1
if not append:
    for f in old:
        stem = os.path.basename(f)[:-4]
        for leftover in glob.glob(os.path.join(dst, f'{stem}.*')) + glob.glob(os.path.join(dst, 'w*', f'{stem}.*')):
            os.remove(leftover)

SRGB = ImageCms.createProfile('sRGB')
for i, f in enumerate(files, start):
    im = ImageOps.exif_transpose(Image.open(f))
    icc = im.info.get('icc_profile')
    if icc and 'sRGB' not in ImageCms.getProfileDescription(ImageCms.ImageCmsProfile(io.BytesIO(icc))):
        im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), SRGB, outputMode='RGB')
    im = im.convert('RGB')
    im.thumbnail((LONG_SIDE, LONG_SIDE), Image.LANCZOS)
    out = os.path.join(dst, f'{i:02d}.jpg')
    im.save(out, quality=80, optimize=True, progressive=True)
    print(f'{os.path.basename(f)} → {out}  {im.width}×{im.height}  {os.path.getsize(out) // 1024} KB')
