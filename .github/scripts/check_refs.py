"""CI check: every local file referenced from site/ HTML and CSS exists.

Checks src/href/poster/srcset attributes and CSS url(...). Root-absolute paths ("/x.js") resolve
against the site root. External URLs, anchors, data: URIs, mailto/tel and query strings are ignored.
usage: python3 check_refs.py site
"""
import pathlib, re, sys, urllib.parse

root = pathlib.Path(sys.argv[1]).resolve()
ATTR = re.compile(r'''\b(?:src|href|poster|data-src)\s*=\s*["']([^"'<>]+)["']''', re.I)
SRCSET = re.compile(r'''\bsrcset\s*=\s*["']([^"']+)["']''', re.I)
CSSURL = re.compile(r'''url\(\s*["']?([^"')]+)["']?\s*\)''')
SKIP = ("%23", "http:", "https:", "//", "data:", "mailto:", "tel:", "javascript:", "#", "blob:", "about:", "{", "$")

missing = {}
for page in sorted(list(root.rglob("*.html")) + list(root.rglob("*.css"))):
    text = page.read_text(encoding="utf-8", errors="replace")
    # ignore refs that live inside <script> blocks (templated strings, generated markup)
    text = re.sub(r"<script\b[^>]*>.*?</script>", "", text, flags=re.S | re.I) if page.suffix == ".html" else text
    refs = ATTR.findall(text) + CSSURL.findall(text)
    for s in SRCSET.findall(text):
        refs += [part.strip().split(" ")[0] for part in s.split(",")]
    for ref in refs:
        ref = ref.strip()
        if not ref or ref.lower().startswith(SKIP) or "${" in ref:
            continue
        path = urllib.parse.unquote(ref.split("#")[0].split("?")[0])
        if not path:
            continue
        target = (root / path.lstrip("/")) if path.startswith("/") else (page.parent / path)
        target = target.resolve()
        if target.is_dir():
            target = target / "index.html"
        if not target.exists():
            missing.setdefault(str(page.relative_to(root)), set()).add(ref)

for page, refs in missing.items():
    for r in sorted(refs):
        print(f"::error file=site/{page}::missing file referenced: {r}")
print(f"{sum(len(v) for v in missing.values())} missing reference(s) in {len(missing)} file(s)")
sys.exit(1 if missing else 0)
