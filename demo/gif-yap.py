"""README demo GIF'ini üretir: sentetik bir "ham çekim" çizer, repodaki gerçek araçlarla
(paketle.mjs, kurgu.mjs, altyazi.mjs) kurgular ve önce/sonra animasyonunu assets/demo.gif'e yazar.

    uv run --with pillow python demo/gif-yap.py

Gerekenler: node, ffmpeg (PATH'te), Pillow. Konuşma yerine kelime anlarında ton kullanılır;
görüntüdeki konuşma balonu o anda söylenen kelimeyi gösterir.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

KOK = Path(__file__).resolve().parent.parent
SCRIPTS = KOK / "plugins/vlog-kurgu/skills/vlog-kurgu/scripts"
CIKTI = KOK / "assets/demo.gif"
FF = os.environ.get("FFMPEG", "ffmpeg")
TMP = Path(tempfile.mkdtemp(prefix="vlog-kurgu-demo-"))
EDIT = TMP / "edit"

KELIMELER = [
    ("Merhaba", 0.5, 0.9), ("arkadaşlar,", 1.0, 1.6), ("bugün", 1.7, 2.0), ("Kapadokya’dayız.", 2.1, 2.9),
    ("Balonlar", 5.5, 6.0), ("havalanıyor!", 6.1, 6.8),
    ("eee", 7.2, 7.6), ("şey", 7.8, 8.1),
    ("Muhteşem", 9.0, 9.6), ("bir", 9.7, 9.8), ("manzara.", 9.9, 10.6),
]
SURE = 12.0
RW, RH, RFPS = 1280, 720, 30
CROP_W = 404  # ih*9/16, çift sayıya yuvarlandı
CROP_X = (RW - CROP_W) // 2
RANGES = [(0.4, 3.0, "GİRİŞ"), (5.4, 6.9, "BALON"), (8.9, 10.7, "KAPANIŞ")]


def font(ad, boy):
    for yol in (f"C:/Windows/Fonts/{ad}", f"/usr/share/fonts/truetype/dejavu/{ad}", f"/Library/Fonts/{ad}"):
        if Path(yol).exists():
            return ImageFont.truetype(yol, boy)
    return ImageFont.truetype("DejaVuSans.ttf", boy)


F = {k: font(*v) for k, v in {
    "baslik": ("arialbd.ttf", 40), "orta": ("arialbd.ttf", 24), "kucuk": ("arial.ttf", 18),
    "balon": ("arialbd.ttf", 34), "mono": ("consola.ttf", 17), "monob": ("consolab.ttf", 17),
}.items()}

BG = (13, 17, 23)
YAZI = (230, 237, 243)
SOLUK = (139, 148, 158)
YESIL = (63, 185, 80)
KIRMIZI = (248, 81, 73)
GRI = (72, 79, 88)


def calistir(*a, **kw):
    return subprocess.run(a, check=True, capture_output=True, text=True, encoding="utf-8", **kw).stdout


# 1) Ham çekimi çiz: gün doğumu, yükselen balon, konuşma balonu.
def ham_kare(t):
    im = Image.new("RGB", (RW, RH))
    d = ImageDraw.Draw(im)
    for y in range(RH):
        k = y / RH
        d.line([(0, y), (RW, y)], fill=(int(40 + 200 * k), int(70 + 90 * k), int(140 - 40 * k)))
    d.ellipse((900, 470, 1040, 610), fill=(255, 214, 120))  # güneş
    d.polygon([(0, 560), (250, 470), (520, 560), (800, 450), (1100, 540), (RW, 500), (RW, RH), (0, RH)], fill=(92, 52, 40))
    d.polygon([(0, 640), (400, 580), (900, 650), (RW, 600), (RW, RH), (0, RH)], fill=(60, 34, 28))
    bx, by = RW / 2 + 30 * (t / SURE), 560 - 300 * (t / SURE)
    d.ellipse((bx - 75, by - 95, bx + 75, by + 65), fill=(214, 64, 69))
    d.ellipse((bx - 30, by - 95, bx + 30, by + 65), fill=(240, 160, 60))
    d.line([(bx - 55, by + 35), (bx - 18, by + 105)], fill=(60, 40, 30), width=3)
    d.line([(bx + 55, by + 35), (bx + 18, by + 105)], fill=(60, 40, 30), width=3)
    d.rectangle((bx - 20, by + 100, bx + 20, by + 128), fill=(120, 80, 40))
    soz = next((w for w, s, e in KELIMELER if s <= t < e), None)
    if soz:
        g = d.textlength(soz, font=F["balon"])
        x0 = RW / 2 - g / 2 - 22
        d.rounded_rectangle((x0, 40, x0 + g + 44, 104), 18, fill=(255, 255, 255))
        d.text((x0 + 22, 54), soz, font=F["balon"], fill=(20, 20, 20))
    return im


def ham_video():
    EDIT.mkdir(parents=True)
    kosul = "+".join(f"between(t,{s},{e})" for _, s, e in KELIMELER)
    p = subprocess.Popen([
        FF, "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{RW}x{RH}", "-r", str(RFPS), "-i", "-",
        "-f", "lavfi", "-i", f"aevalsrc='0.4*sin(2*PI*330*t)*gt({kosul},0)':s=48000:d={SURE}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
        str(TMP / "C01.mp4"),
    ], stdin=subprocess.PIPE)
    for i in range(int(SURE * RFPS)):
        p.stdin.write(ham_kare(i / RFPS).tobytes())
    p.stdin.close()
    assert p.wait() == 0


# 2) Gerçek araçlarla kurgula.
def kurgula():
    (EDIT / "transcripts").mkdir()
    (EDIT / "transcripts/C01.json").write_text(json.dumps(
        {"words": [{"text": w, "start": s, "end": e, "type": "word"} for w, s, e in KELIMELER]}, ensure_ascii=False),
        encoding="utf-8")
    node = lambda s, *a: calistir("node", str(SCRIPTS / s), *a)
    node("paketle.mjs", str(EDIT / "transcripts"), "-o", str(EDIT / "takes_packed.md"))
    edl = {"fps": 30, "size": [1080, 1920], "sources": {"C01": "../C01.mp4"},
           "ranges": [{"source": "C01", "start": s, "end": e, "vf": f"crop={CROP_W}:{RH}:{CROP_X}:0", "beat": b}
                      for s, e, b in RANGES]}
    (EDIT / "edl.json").write_text(json.dumps(edl, ensure_ascii=False), encoding="utf-8")
    log = node("kurgu.mjs", str(EDIT / "edl.json"), "-o", str(EDIT / "onizleme.mp4"), "--onizleme", f"--ffmpeg={FF}")
    node("altyazi.mjs", str(EDIT / "edl.json"), str(EDIT / "transcripts"), "-o", str(EDIT / "altyazi.srt"))
    stil = "FontName=Arial,Bold=1,FontSize=13,Outline=2,MarginV=40"
    calistir(FF, "-y", "-v", "error", "-i", "onizleme.mp4", "-vf", f"subtitles=altyazi.srt:force_style='{stil}'",
             "-c:a", "copy", "son.mp4", cwd=EDIT)
    lufs = re.search(r"Ses: (-?[\d.]+) LUFS", log).group(1)
    sure = float(re.search(r"Süre: ([\d.]+) sn", log).group(1))
    return lufs, sure


def kareler(video, fps, boyut):
    d = TMP / f"k-{Path(video).stem}"
    d.mkdir()
    calistir(FF, "-v", "error", "-i", str(video), "-vf", f"fps={fps},scale={boyut[0]}:{boyut[1]}", str(d / "%04d.png"))
    return [Image.open(p).convert("RGB") for p in sorted(d.glob("*.png"))]


# 3) GIF sahneleri (960x540, 10 fps).
W, H, FPS = 960, 540, 10


def tuval():
    im = Image.new("RGB", (W, H), BG)
    return im, ImageDraw.Draw(im)


def ortala(d, y, metin, f, renk=YAZI):
    d.text(((W - d.textlength(metin, font=f)) / 2, y), metin, font=f, fill=renk)


def baslik_sahnesi():
    im, d = tuval()
    ortala(d, 190, "vlog-kurgu", F["baslik"])
    ortala(d, 250, "Ham çekim  →  döküm  →  kesim  →  dikey Shorts + altyazı", F["orta"], SOLUK)
    ortala(d, 300, "Claude Code ile Türkçe vlog kurgusu", F["kucuk"], SOLUK)
    return [im] * int(2.0 * FPS)


def ham_sahnesi():
    vw, vh = 640, 360
    x0, y0 = (W - vw) // 2, 70
    out = []
    for i, kare in enumerate(kareler(TMP / "C01.mp4", FPS, (vw, vh))):
        t = i / FPS
        im, d = tuval()
        d.text((x0, 24), "1. Ham çekim", font=F["orta"], fill=YAZI)
        d.text((x0 + 170, 29), "12 sn · 16:9 · uzun sessizlik ve “eee şey” var", font=F["kucuk"], fill=SOLUK)
        im.paste(kare, (x0, y0))
        d.rectangle((x0 + CROP_X * vw / RW, y0, x0 + (CROP_X + CROP_W) * vw / RW, y0 + vh), outline=(255, 255, 255), width=2)
        d.text((x0 + (CROP_X + CROP_W) * vw / RW + 8, y0 + 6), "9:16", font=F["kucuk"], fill=YAZI)
        ty = y0 + vh + 28
        px = lambda s: x0 + s / SURE * vw
        d.rectangle((x0, ty, x0 + vw, ty + 22), fill=(48, 26, 30))
        for s, e, _ in RANGES:
            d.rectangle((px(s), ty, px(e), ty + 22), fill=(28, 60, 36))
        for w, s, e in KELIMELER:
            tut = any(a <= s and e <= b for a, b, _ in RANGES)
            d.rectangle((px(s), ty + 4, px(e), ty + 18), fill=YESIL if tut else KIRMIZI)
        d.line((px(t), ty - 6, px(t), ty + 28), fill=(255, 255, 255), width=3)
        ly = ty + 40
        d.rectangle((x0, ly + 4, x0 + 12, ly + 16), fill=YESIL)
        d.text((x0 + 20, ly), "tutulan konuşma", font=F["kucuk"], fill=SOLUK)
        d.rectangle((x0 + 190, ly + 4, x0 + 202, ly + 16), fill=KIRMIZI)
        d.text((x0 + 210, ly), "kesilen: dolgu sözcükleri", font=F["kucuk"], fill=SOLUK)
        d.rectangle((x0 + 440, ly + 4, x0 + 452, ly + 16), fill=(48, 26, 30))
        d.text((x0 + 460, ly), "kesilen: sessizlik", font=F["kucuk"], fill=SOLUK)
        out.append(im)
    return out


def karar_sahnesi():
    im, d = tuval()
    x = 80
    d.text((x, 40), "2. Ajan dökümü okur, kararı verir", font=F["orta"], fill=YAZI)
    d.text((x, 76), "edit/takes_packed.md  (paketle.mjs çıktısı)", font=F["kucuk"], fill=SOLUK)
    y = 120
    for satir in (EDIT / "takes_packed.md").read_text(encoding="utf-8").splitlines():
        if not satir.strip():
            continue
        if satir.startswith("##"):
            d.text((x, y), satir, font=F["monob"], fill=SOLUK)
        elif satir.startswith("…"):
            d.text((x, y), satir, font=F["mono"], fill=KIRMIZI)
            d.text((W - 200, y), "KES", font=F["monob"], fill=KIRMIZI)
        elif "eee" in satir:
            bas, son = satir.split(" eee", 1)
            d.text((x, y), bas, font=F["mono"], fill=YAZI)
            d.text((x + d.textlength(bas, font=F["mono"]), y), " eee" + son, font=F["mono"], fill=KIRMIZI)
            d.text((W - 200, y), "TUT / KES", font=F["monob"], fill=YESIL)
        else:
            d.text((x, y), satir, font=F["mono"], fill=YAZI)
            d.text((W - 200, y), "TUT", font=F["monob"], fill=YESIL)
        y += 32
    y += 24
    d.text((x, y), "edit/edl.json", font=F["kucuk"], fill=SOLUK)
    y += 32
    for s, e, b in RANGES:
        d.text((x, y), f'{{ "start": {str(s) + ",":<5} "end": {str(e) + ",":<5} "vf": "crop=…", "beat": "{b}" }}', font=F["mono"], fill=YAZI)
        y += 28
    return [im] * int(4.0 * FPS)


def sonuc_sahnesi(lufs, sure):
    vw, vh = 270, 480
    kar = kareler(EDIT / "son.mp4", FPS, (vw, vh))
    out = []
    for kare in kar + [kar[-1]] * int(1.5 * FPS):
        im, d = tuval()
        x = 120
        d.text((x, 140), "3. Sonuç", font=F["orta"], fill=YAZI)
        for j, s in enumerate([f"{sure:.1f} sn  (ham: 12 sn)", "9:16 dikey kırpma", "Türkçe altyazı (altyazi.srt)",
                               f"ses {lufs} LUFS, 30 ms geçişler", "“eee şey” ve sessizlik yok"]):
            cy = 190 + j * 34 + 12
            d.line([(x + 2, cy), (x + 9, cy + 7), (x + 22, cy - 8)], fill=YESIL, width=4)
            d.text((x + 30, 192 + j * 34), s, font=F["kucuk"], fill=YAZI)
        d.text((x, 400), "kurgu.mjs + altyazi.mjs çıktısı, düzenlenmedi", font=F["kucuk"], fill=SOLUK)
        im.paste(kare, (W - vw - 140, 30))
        out.append(im)
    return out


def main():
    if not shutil.which(FF):
        sys.exit("ffmpeg bulunamadı")
    print("ham çekim çiziliyor…")
    ham_video()
    print("kurgulanıyor…")
    lufs, sure = kurgula()
    sahneler = baslik_sahnesi() + ham_sahnesi() + karar_sahnesi() + sonuc_sahnesi(lufs, sure)
    kd = TMP / "gif"
    kd.mkdir()
    for i, im in enumerate(sahneler):
        im.save(kd / f"{i:04d}.png")
    CIKTI.parent.mkdir(exist_ok=True)
    calistir(FF, "-y", "-v", "error", "-framerate", str(FPS), "-i", str(kd / "%04d.png"), "-vf",
             "split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
             str(CIKTI))
    print(f"{len(sahneler)} kare, {CIKTI.stat().st_size / 1e6:.1f} MB → {CIKTI}  (ara dosyalar: {TMP})")


if __name__ == "__main__":
    main()
