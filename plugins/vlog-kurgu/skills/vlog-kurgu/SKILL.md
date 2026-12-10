---
name: vlog-kurgu
description: Ham vlog ve kamera görüntülerini kurgular. Döküm çıkarma, gereksiz sözleri ve boşlukları kesme, en iyi çekimi seçme, ses temizleme, renk, 16:9'dan dikeye kırpma, altyazı, üst grafik ve vlogdan Shorts/Reels çıkarma işlerinde kullan. Tetikleyiciler: vlog, kurgu, edit, ham görüntü, kesme, çekim, klip, reframe, shorts, reels, altyazı, video düzenle.
---

# Vlog kurgu

[browser-use/video-use](https://github.com/browser-use/video-use) (MIT) yaklaşımının Türkçe ve Node.js uyarlaması:
Python gerekmez, araçlar `node` + `ffmpeg` ile çalışır. Kullanıcıyla Türkçe konuşurum.

## İlkeler
1. Ham dosyaya asla dokunma. Tüm çıktılar `<görüntü klasörü>/edit/` altında.
2. Karar önce sesten çıkar. Dökümü okurum, görüntüyü yalnız karar anlarında karelerle kontrol ederim.
   Videoyu insan gibi izleyip dinleyemem; müzik ritmi ve duygu zamanlamasında son söz kullanıcının.
3. Kurgudan önce sade Türkçe plan: şekil, hangi çekimler, kesim yönü, grafik, renk, süre tahmini.
   Kişisel ve mahrem içerik, hikâyeyi değiştiren karar ya da ilk kurgu için onay alırım.
4. Kullanıcıya göstermeden önce kendi çıktımı denetlerim.

## Ön koşul
- `ffmpeg` ve `ffprobe` PATH'te olmalı (ya da araçlara `--ffmpeg=<yol>` verilir). Yoksa kurulumu kullanıcıya söylerim:
  Windows `winget install Gyan.FFmpeg`, macOS `brew install ffmpeg`, Linux paket yöneticisi.
- Kelime düzeyinde zaman damgalı döküm. Kullanıcıya hangisini istediğini sorarım:
  - **ElevenLabs Scribe** (`scribe_v1`, `timestamps_granularity=word`, `tag_audio_events=true`): en iyi Türkçe sonuç,
    ücretli, API anahtarı kullanıcıdadır. Anahtarı sohbete yazdırmam; ortam değişkeninden okunur.
  - **Yerel Whisper** (ücretsiz, internet gerekmez): `faster-whisper` ya da `openai-whisper` ile
    `--language tr --word_timestamps True --output_format json`.
  - Ajanın zaten bir döküm aracı/bağlantısı varsa onu kullanırım; çıktı kelime + başlangıç + bitiş içermeli.
- Araçlar bu skill'in `scripts/` klasöründe: `paketle.mjs`, `kurgu.mjs`, `altyazi.mjs`.

## Süreç
1. **Envanter:** `ffprobe` ile her dosyanın süresi, çözünürlüğü, kare hızı, sesi. Sonucu `edit/project.md`'ye yaz.
2. **Döküm:** Sesi çıkar (`ffmpeg -i X -vn -ac 1 -ar 16000 -c:a aac edit/audio/<ad>.m4a`), dök,
   sonucu `edit/transcripts/<kaynak-adı>.json` olarak sakla. Dosya değişmedikçe yeniden dökme (maliyet).
   Uzun ve ücretli dökümde önce süreyi ve tahmini maliyeti kullanıcıya söyle.
3. **Paket döküm:** `node scripts/paketle.mjs edit/transcripts -o edit/takes_packed.md`.
   Kelimeler 0,5 sn sessizlikte öbeklenir: `[002.52-005.36] cümle`. Kararları bundan veririm.
4. **Sorun taraması:** Sürçme, tekrar, kötü çekim, uzun sessizlik. Birden çok çekimde en temiz olanı seç.
5. **Plan ve EDL:** Kullanıcıya plan, onaydan sonra `edit/edl.json` (biçim aşağıda).
6. **Kesim:** `node scripts/kurgu.mjs edit/edl.json -o edit/onizleme.mp4 --onizleme` (yarı çözünürlük, hızlı).
7. **Denetim:** Her kesim noktasının ±1,5 sn kareleri (`ffmpeg -ss T -i X -frames:v 1`), ses sıçraması, LUFS.
   Dikey çıktıda konu kadrajda ve Shorts arayüzünün altında kalmıyor mu? En çok 3 düzeltme turu.
8. **Altyazı:** `node scripts/altyazi.mjs edit/edl.json edit/transcripts -o edit/altyazi.srt`, sonra
   isteğe göre yak: `-vf "subtitles=edit/altyazi.srt:force_style='FontSize=14,Outline=2,MarginV=60'"`.
9. **Teslim:** Son render `--onizleme` olmadan, `edit/project.md`'ye not: kararlar, süre, LUFS, kalan işler.

## Değişmez üretim kuralları
1. Kelime içinden kesme; kesim kenarları dökümdeki kelime sınırına oturur.
2. Her kesime 30–200 ms pay ver; dökümler 50–100 ms kayabilir. Hızlı kurguda dar, sakin anlatımda geniş.
3. Her parça başı ve sonunda 30 ms ses geçişi; yoksa kesimlerde pat sesi çıkar. `kurgu.mjs` bunu yapar.
4. Parça parça çıkar, sonra kayıpsız birleştir. Grafik eklerken tek geçişte tüm filtreleri yığma.
5. Altyazı en son eklenir; grafik altyazının üstüne binmesin. Altyazı zamanı çıktıya göredir:
   `çıktı = kelime.başla − parça.başla + parça.ofset` (`altyazi.mjs` bunu yapar).
6. Üst grafik videosunun kendi sıfırı olmalı: `setpts=PTS-STARTPTS+T/TB`. Yoksa animasyonun ortası görünür.
7. Kelime düzeyinde, dolgu sözcükleri ("ııı", "eee") silinmemiş döküm kullan; kesim kararı onlara bakar.
8. Ses ve görüntü birlikte düşünülür; kesim iki izde de iş görmeli.

## Kesim zanaatı
- Aday kesim: 400 ms üstü sessizlik temiz, 150–400 ms görüntüyle kontrol, 150 ms altı riskli.
- Gülüş, şaşkınlık, tepki hikâyedir; vuruştan sonra da biraz devam et.
- Konuşmacı değişiminde 400–600 ms hava bırak.
- Aşırı sıkıştırma vlogun ruhunu öldürür: ortam sesi ve küçük anlar kalabilir, her nefesi kesme.
- Şekil seçenekleri: varış → öne çıkanlar → sessiz an → dönüş; kanca → sorun → yolculuk → sonuç.

## Ses temizleme
Sırasıyla, yalnız gerekiyorsa, her adımdan sonra ölç:
`highpass=f=80` (rüzgâr, uğultu), `afftdn=nr=10:nf=-40` (sabit gürültü; fazlası metalik yapar),
`deesser` (sert s), sonda `loudnorm=I=-14:TP=-1.5:LRA=11` (`kurgu.mjs` yapar).
Müzik konuşmanın altındayken −12…−15 dB kısılır (`sidechaincompress` ya da zamanlı `volume`).
Dinleyemem: temizlikten sonra kısa örnek çıkarıp kullanıcıya dinletirim.

## Renk
Preset değil, kareye bakarak karar. Tek şeyi değiştir, tekrar bak.
- Düzeltme: `eq=contrast=1.05:saturation=1.05:brightness=0.01`, `colorbalance=...`, `curves=...`.
- Kullanıcının kanal görünümü varsa `lut3d=<dosya.cube>`.
- Önce klipler arası eşitleme. Parça başına uygula, ten rengini mutlaka kontrol et, istenmedikçe abartma.

## Dikey kırpma (16:9 → 9:16)
Otomatik yüz takibi yok. Karar anlarında kare çıkar, konunun x konumunu not al, parça başına
`crop=ih*9/16:ih:x:0` ver (1080p kaynakta `crop=608:1080:x:0`); `kurgu.mjs` çıktı boyutuna ölçekler.
Konu hareketliyse `x` için zaman ifadesi: `crop=608:1080:'400+60*min(t/2,1)':0`. Kaymayı yumuşat.
Konuşmacı Shorts arayüzünün altında kalmasın. İki kişi varsa bölünmüş kare düşün.

## Grafik ve animasyon
Başlık, harita, veri, teknik açıklama: ayrı klip olarak render et (Remotion, After Effects ya da ffmpeg `drawtext`),
EDL'e üst grafik olarak ekle. Süre: 3 sn altı ancak vurgu için; basit kart 5–7 sn; karmaşık şema 8–14 sn.
Son kare en az 1 sn durur. Anlatılan kelimeye animasyonun doruğu oturur.

## Vlogdan Shorts / Reels
Dökümde kendi başına anlaşılan, güçlü ilk cümleli, 30–60 sn'lik bölümleri seç. İlk 3 sn kancasını
izleyiciyi yanıltacak şekilde başka bir yerden ödünç alma. Öneriyi zaman koduyla listele, en iyi üçünü üret.

## Kurgu programına aktarma
Kullanıcı Premiere, DaVinci Resolve ya da Final Cut'ta bitirmek isterse EDL'den `edit/timeline.fcpxml`
üretilir; ilk seferde programda açıp test ettir.

## EDL biçimi
```json
{
  "fps": 30,
  "size": [1080, 1920],
  "sources": { "C01": "C01.MP4" },
  "ranges": [
    { "source": "C01", "start": 2.42, "end": 6.85, "vf": "crop=608:1080:400:0", "af": "highpass=f=80",
      "beat": "KANCA", "quote": "...", "reason": "En temiz çekim" }
  ],
  "grade": "eq=contrast=1.05"
}
```
`size` çıktı boyutudur; kaynak farklıysa ölçeklenir. `vf`, `af`, `beat`, `quote`, `reason` isteğe bağlıdır.
Göreli kaynak yolları `edl.json` dosyasının klasörüne göre çözülür. Altyazı için dökümler
`<transcripts>/<kaynak anahtarı>.json` adıyla durur (ör. `C01.json`).
