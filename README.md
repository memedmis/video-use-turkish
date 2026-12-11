# 🎬 video-use-turkish

**Ham vlog görüntünü yapay zekâ ajanına ver, kurgusunu birlikte yapın.**

`vlog-kurgu`, Claude Code gibi kodlama ajanları için Türkçe bir video kurgu skill'idir.
Ajan çekimlerini dökümden okur, sürçmeleri, tekrarları ve boşlukları ayıklar, en iyi
çekimi seçer, kesimleri yapar, sesi temizler, rengi eşitler, 16:9'dan dikeye kırpar,
altyazı ekler ve vlogdan Shorts/Reels çıkarır. Her adımda kararı sana sorar.

> Bu proje [**browser-use/video-use**](https://github.com/browser-use/video-use) (MIT)
> yaklaşımının Türkçe uyarlamasıdır. Farkları: Türkçe iş akışı ve kurallar, Python
> gerektirmeyen Node.js araçları, ElevenLabs'e ek olarak ücretsiz yerel Whisper desteği,
> Türkçe altyazı üretimi. İngilizce ve daha kapsamlı bir araç arıyorsan orijinaline bak.

![vlog-kurgu demo: 12 saniyelik ham çekimden sessizliği ve "eee şey"i kesip altyazılı dikey 6 saniyelik video çıkarma](assets/demo.gif)

<sub>Sentetik test çekimi; kurgu, kırpma ve altyazı repodaki araçların düzenlenmemiş çıktısıdır.
Yeniden üretmek için: `uv run --with pillow python demo/gif-yap.py`</sub>

[English](#english)

## Nasıl çalışır?

```
Sen:  "Bu klasördeki Kapadokya çekimlerinden 8 dakikalık bir vlog ve 3 Shorts çıkar"
Ajan: 1. Envanter   → dosyalar, süreler, çözünürlük, ses
      2. Döküm      → kelime düzeyinde zaman damgalı (ElevenLabs Scribe ya da yerel Whisper)
      3. Paketleme  → [002.52-005.36] Merhaba arkadaşlar...   (ajan videoyu bundan "okur")
      4. Plan       → şekil, çekim seçimi, süre; senin onayın
      5. Kesim      → EDL'den parça parça, 30 ms ses geçişli, kayıpsız birleştirme, -14 LUFS
      6. Denetim    → her kesim noktasında kare ve ses kontrolü
      7. Altyazı    → kurgulanmış zamana göre SRT
```

Ham dosyalarına **asla dokunmaz**; her şey `edit/` klasörüne yazılır. Hikâyeyi değiştiren
kararlar, kişisel anlar ve ilk kurgu için onay ister. Videoyu insan gibi izleyip
dinleyemediğini bilir: müzik ritmi ve duygu zamanlamasında son söz senindir.

## Kurulum

**Gerekenler:** [Node.js](https://nodejs.org) 20+ ve [ffmpeg](https://ffmpeg.org)
(Windows: `winget install Gyan.FFmpeg`, macOS: `brew install ffmpeg`).

**Döküm için birini seç:**
- **ElevenLabs Scribe:** En iyi Türkçe sonuç, ücretli. API anahtarını ortam değişkeni olarak ver.
- **Yerel Whisper:** Ücretsiz, internetsiz: `pip install faster-whisper` ya da `openai-whisper`.

### Claude Code

```
/plugin marketplace add zeusgromx/video-use-turkish
/plugin install vlog-kurgu@vlog-kurgu
```

> **Not:** `@` işaretinden sonraki ad repo adı (`video-use-turkish`) değil, eklenti kataloğunun adıdır (`vlog-kurgu`). Bu ad `.claude-plugin/marketplace.json` dosyasındaki `name` alanından gelir. Kurulu katalogları `/plugin marketplace list` ile görebilirsin ([#1](https://github.com/zeusgromx/video-use-turkish/issues/1)).

ya da elle:

```bash
git clone https://github.com/zeusgromx/video-use-turkish
cp -r video-use-turkish/plugins/vlog-kurgu/skills/vlog-kurgu ~/.claude/skills/
```

### Diğer ajanlar (Codex, Cursor, Gemini CLI…)

[`SKILL.md`](plugins/vlog-kurgu/skills/vlog-kurgu/SKILL.md) dosyasını ajanının skill ya da
kurallar klasörüne koy; araçlar `scripts/` altında, düz Node.js.

## Kullanım

Çekimlerinin olduğu klasörde ajanı aç ve anlat:

- "Bu çekimlerden 6–8 dakikalık bir vlog kurgula, sürçmeleri ve uzun sessizlikleri at"
- "Vlogdan en iyi 3 anı 45 saniyelik dikey Shorts yap, altyazılı"
- "Sesi temizle, rüzgâr var; sonra bana 10 saniyelik örnek dinlet"

## Araçlar

Skill'in kullandığı araçları elle de çalıştırabilirsin:

| Araç | Ne yapar |
|---|---|
| `paketle.mjs <transcripts> -o takes_packed.md` | Kelime dökümünü 0,5 sn sessizlikte öbekler: `[002.52-005.36] cümle`. Scribe ve Whisper JSON okur. |
| `kurgu.mjs edl.json -o cikti.mp4 [--onizleme]` | [EDL](examples/edl.json)'den kurgu: parça başına renk/kırpma/ses filtresi, 30 ms ses geçişi, kayıpsız birleştirme, -14 LUFS, süre denetimi. |
| `altyazi.mjs edl.json <transcripts> -o altyazi.srt` | Kesilmiş videonun altyazısı: kelimeleri çıktı zamanına taşır, kısa okunur satırlara böler. |

## Durum: erken sürüm

- Araçlar, bilinen anlarda ses içeren sentetik bir test videosuyla **uçtan uca test
  ediliyor** (`npm test`; CI'da her değişiklikte çalışır): öbekleme, kesim süresi, dikey
  çıktı, ses seviyesi, kesilen sözlerin gerçekten çıkması ve altyazı zamanlaması.
- **Gerçek bir vlog üzerinde henüz kapsamlı denenmedi.** İlk denemende kısa bir klip ile
  başla ve sonucu [issue olarak](https://github.com/zeusgromx/video-use-turkish/issues) paylaş.
- Otomatik yüz takibi yok; dikey kırpmada ajan kareye bakıp kadrajı kendisi belirler.

## Katkı

Gerçek çekimlerdeki deneyimlerin, kesim kuralı önerileri, yeni döküm biçimleri ve
FCPXML dışa aktarımı özellikle değerli. Değişiklikten sonra `npm test` çalıştır.

## Lisans ve kaynak

[MIT](LICENSE). Yaklaşım ve kesim ilkeleri [browser-use/video-use](https://github.com/browser-use/video-use)
projesinden uyarlanmıştır (MIT, © 2026 Browser Use). Bu repo onların kodunu içermez;
araçlar Node.js ile yeniden yazılmıştır.

İşine yaradıysa bir ⭐ başka içerik üreticilerin de bulmasına yardım eder.

---

## English

**vlog-kurgu** is a Turkish-language video editing skill for AI coding agents (Claude Code,
Codex, Cursor…). The agent reads your footage through a word-level transcript, removes
stumbles, repeats and dead air, picks the best take, cuts with 30 ms audio fades, cleans
audio, grades, reframes 16:9 to vertical, generates subtitles and pulls Shorts/Reels out
of a vlog, asking you before story-changing decisions. It is a Turkish adaptation of
[browser-use/video-use](https://github.com/browser-use/video-use) with Node.js tools
(no Python), local Whisper support and Turkish subtitle generation.
