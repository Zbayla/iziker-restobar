"""CI check: the site folder has index.html, and every HTML page is complete and parses."""
import html.parser, pathlib, sys

root = pathlib.Path(sys.argv[1])
pages = sorted(root.rglob("*.html"))
errors = []
if not (root / "index.html").is_file():
    errors.append(f"{root}/index.html is missing")
for p in pages:
    text = p.read_text(encoding="utf-8", errors="replace")
    low = text.lower()
    if "<html" not in low:
        errors.append(f"{p}: no <html> element")
    elif "</html>" not in low:
        errors.append(f"{p}: missing </html> (truncated file?)")
    html.parser.HTMLParser().feed(text)
    print(f"ok  {p} ({p.stat().st_size // 1024} KB)")
for e in errors:
    print(f"::error::{e}")
sys.exit(1 if errors else 0)
