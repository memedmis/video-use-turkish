// Döküm okuyucu: farklı servislerin JSON çıktısını tek biçime çevirir.
//   [{ text, start, end }]  (saniye, yalnız konuşulan kelimeler)
// Desteklenen biçimler:
//   - ElevenLabs Scribe:  { words: [{ text, start, end, type: "word" | "spacing" | "audio_event" }] }
//   - Whisper (openai-whisper, faster-whisper, word_timestamps): { segments: [{ words: [{ word, start, end }] }] }
//   - Genel:              { words: [{ text|word, start, end }] }  ya da doğrudan dizi
import fs from 'node:fs';

export function kelimeler(json) {
  const veri = typeof json === 'string' ? JSON.parse(json) : json;
  let ham;
  if (Array.isArray(veri)) ham = veri;
  else if (Array.isArray(veri.words)) ham = veri.words;
  else if (Array.isArray(veri.segments)) ham = veri.segments.flatMap((s) => s.words ?? []);
  else throw new Error('Döküm biçimi tanınmadı: "words" ya da "segments[].words" bekleniyordu.');

  return ham
    .filter((w) => (w.type ?? 'word') === 'word')
    .map((w) => ({ text: String(w.text ?? w.word ?? '').trim(), start: Number(w.start), end: Number(w.end) }))
    .filter((w) => w.text && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start)
    .sort((a, b) => a.start - b.start);
}

export function dosyadanKelimeler(yol) {
  return kelimeler(fs.readFileSync(yol, 'utf8'));
}

export const sn = (t) => t.toFixed(2).padStart(6, '0');
