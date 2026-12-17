"""Writes the list of app files into sw.js and bumps its cache version.
Run after changing or adding files:  python3 tools/update-sw.py"""
import hashlib, json, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
skip_dirs = {'.git', 'tools', 'licenses', 'node_modules'}
skip_files = {'sw.js', 'README.md', '.nojekyll', 'dev-preview.html'}
files, h = [], hashlib.sha1()
for d, dirs, fs in os.walk(root):
    dirs[:] = sorted(x for x in dirs if x not in skip_dirs)
    for f in sorted(fs):
        rel = os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/')
        if f in skip_files or f.endswith('.map'):
            continue
        files.append(rel)
        with open(os.path.join(root, rel), 'rb') as fh:
            h.update(rel.encode()); h.update(fh.read())
sw_path = os.path.join(root, 'sw.js')
src = open(sw_path).read()
src = re.sub(r"const CACHE = '[^']*';", f"const CACHE = 'jumpy-{h.hexdigest()[:10]}';", src)
src = re.sub(r"const FILES = \[[\s\S]*?\];", 'const FILES = ' + json.dumps(['./'] + files, indent=2) + ';', src)
open(sw_path, 'w').write(src)
print(len(files), 'files listed')
