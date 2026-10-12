import zipfile, os

# pack-cf.py 位于 backend/scripts，往上三层即 gds-miniapp 根
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
base = os.path.join(ROOT, 'backend', 'cloudfunctions')
out_dir = os.path.join(ROOT, 'backend', 'dist', 'cloudfunctions')
os.makedirs(out_dir, exist_ok=True)

specs = {
    'seedTestData': ['index.js', 'package.json', 'data.json'],
    'dataQuery': ['index.js', 'package.json'],
    'csSync': ['index.js', 'package.json'],
}

for fn, files in specs.items():
    src = os.path.join(base, fn)
    out = os.path.join(out_dir, fn + '.zip')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in files:
            fp = os.path.join(src, f)
            if os.path.exists(fp):
                z.write(fp, f)
            else:
                print('MISSING', fp)
    print('zipped', out, os.path.getsize(out), 'bytes')
