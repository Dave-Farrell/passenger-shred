"""Lists the .sng and .zip files in site/songs so the game can offer them under "On your site, ready to download".

Usage:  python tools/stock-songs.py
Then upload the site folder again. Only put songs there that you have the right to share: anyone with the address can fetch them.
"""
import json, struct
from pathlib import Path

SONGS = Path(__file__).resolve().parent.parent / "site" / "songs"

def sng_info(path):
    """Read the name and artist from the header of a .sng file."""
    b = path.read_bytes()[:65536]
    if b[:6] != b"SNGPKG":
        return {}
    p, out = 34, {}
    (count,), p = struct.unpack_from("<Q", b, p), p + 8
    for _ in range(count):
        pair = []
        for _ in range(2):
            (n,), p = struct.unpack_from("<i", b, p), p + 4
            pair.append(b[p:p + n].decode("utf-8", "replace")); p += n
        out[pair[0].lower()] = pair[1]
    return out

def main():
    SONGS.mkdir(exist_ok=True)
    rows = []
    for f in sorted(SONGS.iterdir()):
        if f.suffix.lower() not in (".sng", ".zip"):
            continue
        try:
            info = sng_info(f) if f.suffix.lower() == ".sng" else {}
        except struct.error:
            info = {}
        rows.append({"file": f.name, "name": info.get("name") or f.stem, "artist": info.get("artist", ""), "size": f.stat().st_size})
        if f.stat().st_size > 25 * 1024 * 1024:
            print(f"Note: {f.name} is over 25 MB, which some free hosts refuse.")
    (SONGS / "catalog.json").write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Listed {len(rows)} song{'' if len(rows) == 1 else 's'} in {SONGS / 'catalog.json'}")

if __name__ == "__main__":
    main()
