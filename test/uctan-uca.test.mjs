// Uçtan uca test: sentetik bir "ham çekim" üretir, üç aracı çalıştırır ve çıktıları doğrular.
// Gerçek konuşma yerine bilinen anlarda 440 Hz ses patlamaları kullanılır; dökümler bu anlara göre yazılır.
//   node --test test/
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FF = process.env.FFMPEG ?? 'ffmpeg';
const SCRIPTS = path.resolve('plugins/vlog-kurgu/skills/vlog-kurgu/scripts');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vlog-kurgu-'));
const edit = path.join(tmp, 'edit');
const node = (script, ...a) => execFileSync(process.execPath, [path.join(SCRIPTS, script), ...a], { encoding: 'utf8' });

// "Kelimeler": [metin, başla, bitir] saniye. 3.0–5.5 arası uzun sessizlik, 7.0'dan sonra "kötü çekim".
const KELIMELER = [
  ['Merhaba', 0.5, 0.9], ['arkadaşlar,', 1.0, 1.6], ['bugün', 1.7, 2.0], ['Kapadokya’dayız.', 2.1, 2.9],
  ['Balonlar', 5.5, 6.0], ['havalanıyor!', 6.1, 6.8],
  ['eee', 7.2, 7.6], ['şey', 7.8, 8.1],
  ['Muhteşem', 9.0, 9.6], ['bir', 9.7, 9.8], ['manzara.', 9.9, 10.6],
];

before(() => {
  fs.mkdirSync(path.join(edit, 'transcripts'), { recursive: true });
  // Konuşma anlarında ses, gerisinde sessizlik.
  const kosul = KELIMELER.map(([, s, e]) => `between(t,${s},${e})`).join('+');
  execFileSync(FF, [
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30:duration=12',
    '-f', 'lavfi', '-i', `aevalsrc='0.5*sin(2*PI*440*t)*gt(${kosul},0)':s=48000:d=12`,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', path.join(tmp, 'C01.mp4'),
  ]);
  // Aynı çekimin iki farklı döküm biçimi: ElevenLabs Scribe ve Whisper.
  const scribe = {
    words: KELIMELER.flatMap(([text, start, end], i) => [
      { text, start, end, type: 'word' },
      ...(i < KELIMELER.length - 1 ? [{ text: ' ', start: end, end: KELIMELER[i + 1][1], type: 'spacing' }] : []),
    ]),
  };
  fs.writeFileSync(path.join(edit, 'transcripts', 'C01.json'), JSON.stringify(scribe));
  const whisper = { segments: [{ words: KELIMELER.map(([word, start, end]) => ({ word: ' ' + word, start, end })) }] };
  fs.writeFileSync(path.join(tmp, 'whisper.json'), JSON.stringify(whisper));
});

test('paketle: 0,5 sn boşlukta öbekler, uzun sessizliği işaretler', () => {
  const out = path.join(edit, 'takes_packed.md');
  node('paketle.mjs', path.join(edit, 'transcripts'), '-o', out);
  const md = fs.readFileSync(out, 'utf8');
  assert.match(md, /^## C01 \(10\.6 sn, 3 öbek\)/m);
  assert.match(md, /\[000\.50-002\.90\] Merhaba arkadaşlar, bugün Kapadokya’dayız\./);
  assert.match(md, /… sessizlik 2\.6 sn/);
  // "havalanıyor!" ile "eee" arası 0,4 sn: aynı öbekte kalır, dolgu sözcükleri ajan görsün diye silinmez.
  assert.match(md, /\[005\.50-008\.10\] Balonlar havalanıyor! eee şey/);
});

test('paketle: Whisper biçimini de okur', () => {
  const out = path.join(tmp, 'whisper.md');
  node('paketle.mjs', path.join(tmp, 'whisper.json'), '-o', out);
  assert.match(fs.readFileSync(out, 'utf8'), /\[000\.50-002\.90\] Merhaba arkadaşlar, bugün Kapadokya’dayız\./);
});

const EDL = {
  fps: 30,
  size: [1080, 1920],
  sources: { C01: '../C01.mp4' },
  ranges: [
    { source: 'C01', start: 0.4, end: 3.0, vf: 'crop=608:1080:656:0', beat: 'GİRİŞ' },
    { source: 'C01', start: 5.4, end: 6.9, vf: 'crop=608:1080:656:0', beat: 'BALON' },
    { source: 'C01', start: 8.9, end: 10.7, vf: 'crop=608:1080:656:0', beat: 'KAPANIŞ' },
  ],
  grade: 'eq=contrast=1.05',
};
const BEKLENEN_SURE = 2.6 + 1.5 + 1.8;

test('kurgu: süre EDL ile tutar, dikey çıktı, ses seviyesi ayarlı', () => {
  fs.writeFileSync(path.join(edit, 'edl.json'), JSON.stringify(EDL));
  const cikti = path.join(edit, 'onizleme.mp4');
  const log = node('kurgu.mjs', path.join(edit, 'edl.json'), '-o', cikti, '--onizleme', `--ffmpeg=${FF}`);
  assert.match(log, /parça 3\/3/);

  const probe = spawnSync(FF, ['-hide_banner', '-i', cikti], { encoding: 'utf8' }).stderr;
  const [, h, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe);
  assert.ok(Math.abs(+h * 3600 + +m * 60 + +s - BEKLENEN_SURE) < 0.15, `süre ${s}`);
  assert.match(probe, /540x960/, 'önizleme yarı çözünürlükte dikey olmalı');

  const lufs = Number(/Ses: (-?[\d.]+) LUFS/.exec(log)?.[1]);
  assert.ok(lufs > -17 && lufs < -11, `LUFS ${lufs}`);
});

test('kurgu: kesilen "eee şey" çıktıda yok (o anlarda ses var mı diye ölçülür)', () => {
  // Çıktıda 2.6–4.1 arası "Balonlar havalanıyor" (sesli), ama kaynaktaki 7.2–8.1 hiç alınmadı.
  // Toplam sesli süre = alınan kelimelerin süresi olmalı (±0,2 sn).
  const cikti = path.join(edit, 'onizleme.mp4');
  const r = spawnSync(FF, ['-hide_banner', '-i', cikti, '-af', 'silencedetect=n=-35dB:d=0.08', '-f', 'null', '-'], {
    encoding: 'utf8',
  }).stderr;
  const sessiz = [...r.matchAll(/silence_duration: ([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
  const sesli = BEKLENEN_SURE - sessiz;
  const alinan = KELIMELER.filter(([, s, e]) => EDL.ranges.some((x) => s >= x.start && e <= x.end)).reduce(
    (a, [, s, e]) => a + (e - s),
    0,
  );
  assert.ok(Math.abs(sesli - alinan) < 0.35, `sesli ${sesli.toFixed(2)} sn, beklenen ${alinan.toFixed(2)} sn`);
});

test('altyazı: zamanlar çıktı çizelgesine taşınır, kesilen sözler yok', () => {
  const out = path.join(edit, 'altyazi.srt');
  node('altyazi.mjs', path.join(edit, 'edl.json'), path.join(edit, 'transcripts'), '-o', out);
  const srt = fs.readFileSync(out, 'utf8');
  assert.doesNotMatch(srt, /eee|şey/);
  // "Balonlar" kaynakta 5.5'te, 2. parça 5.4'te başlıyor ve 2.6 sn ofsetli: 5.5 − 5.4 + 2.6 = 2.7
  assert.match(srt, /00:00:02,700 --> 00:00:04,000\nBalonlar havalanıyor!/);
  // "Muhteşem" 9.0 − 8.9 + 4.1 = 4.2
  assert.match(srt, /00:00:04,200 --> .*\nMuhteşem bir manzara\./);
  // Noktalamadan sonra yeni satır başlar.
  assert.match(srt, /\nMerhaba arkadaşlar, bugün\n|\nMerhaba arkadaşlar,\n/);
});
