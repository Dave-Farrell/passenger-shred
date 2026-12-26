"""Plays the built-in song with a bot, imports a generated .sng, and round-trips a backup."""
import functools, http.server, io, os, struct, tempfile, threading, wave
from pathlib import Path
from playwright.sync_api import sync_playwright

SITE = Path(__file__).resolve().parent.parent / "site"

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def make_sng(path):
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setparams((1, 2, 22050, 0, "NONE", "")); w.writeframes(b"\0\0" * 22050 * 6)
    chart = b"[Song]\n{\n  Resolution = 192\n}\n[SyncTrack]\n{\n  0 = B 120000\n  384 = B 60000\n}\n[ExpertSingle]\n{\n  192 = N 0 0\n  384 = N 1 192\n  384 = N 2 192\n  624 = N 3 0\n}\n"
    files, meta, mask = {"notes.chart": chart, "song.wav": b.getvalue()}, {"name": "Test Song"}, os.urandom(16)
    m = struct.pack("<Q", len(meta))
    for kv in meta.items():
        for x in kv: m += struct.pack("<i", len(x)) + x.encode()
    pos = 26 + 8 + len(m) + 8 + 8 + sum(17 + len(n) for n in files) + 8
    idx, data = struct.pack("<Q", len(files)), b""
    for n, f in files.items():
        idx += bytes([len(n)]) + n.encode() + struct.pack("<QQ", len(f), pos + len(data))
        data += bytes(x ^ mask[i % 16] ^ (i & 255) for i, x in enumerate(f))
    path.write_bytes(b"SNGPKG" + struct.pack("<I", 1) + mask + struct.pack("<Q", len(m)) + m + struct.pack("<Q", len(idx)) + idx + struct.pack("<Q", len(data)) + data)

BOT = """()=>{const done=new Set(),cv=document.getElementById('cv');setInterval(()=>{const s=__shred;if(s.state!=='play')return;const w=Math.min(innerWidth*.47,innerHeight*.46);
for(const n of s.G.notes){if(done.has(n))continue;if(s.now<n.t)break;done.add(n);for(let f=0;f<5;f++)if(n.m>>f&1){const id=done.size*10+f;
cv.dispatchEvent(new PointerEvent('pointerdown',{pointerId:id,clientX:innerWidth/2+(f-2)*.4*w,clientY:innerHeight*.84}));setTimeout(()=>dispatchEvent(new PointerEvent('pointerup',{pointerId:id})),n.len*1000+40)}}},3)}"""
READY = "window.__shred && document.getElementById('play').textContent==='Play'"

def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url, tmp, errors = f"http://127.0.0.1:{srv.server_port}/", Path(tempfile.mkdtemp()), []
    make_sng(tmp / "t.sng")
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        def page():
            g = br.new_context(viewport={"width": 1080, "height": 810}).new_page()
            g.on("pageerror", lambda e: errors.append(str(e))); g.goto(url); g.wait_for_function(READY, timeout=60000); return g
        g = page()
        g.set_input_files("#file", str(tmp / "t.sng")); g.wait_for_function("__shred.songs.length===5")
        t = g.evaluate("__shred.songs[4].chart.diffs[3].map(n=>[n.t,n.m,n.len])")
        assert t == [[0.5, 1, 0], [1, 6, 1], [2.25, 8, 0]], t
        g.wait_for_timeout(500); g.click("#libB")
        with g.expect_download() as d: g.click("#bakB")
        d.value.save_as(tmp / "b.zip")
        h = page(); h.set_input_files("#rstF", str(tmp / "b.zip")); h.wait_for_function("__shred.songs.length===5")
        h.evaluate(BOT); h.click("#play"); h.wait_for_selector("#end:not([hidden])", timeout=90000)
        res = h.inner_text("#endD"); print(res); assert res.startswith("100%"), res
        g.close(); g = None
        k = h; k.evaluate("navigator.serviceWorker.ready.then(()=>1)"); k.wait_for_timeout(800); k.context.set_offline(True); k.reload(); k.wait_for_function(READY, timeout=60000)
        k.wait_for_function("__shred.songs.length===5")
        br.close()
    assert not errors, errors
    print("All checks passed")

if __name__ == "__main__":
    main()
