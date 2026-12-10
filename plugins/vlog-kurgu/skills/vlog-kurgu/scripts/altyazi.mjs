// Kurgulanmış videonun altyazısını (SRT) dökümlerden ve EDL'den üretir.
//   node altyazi.mjs edl.json <transcripts klasörü> -o altyazi.srt [--karakter=32] [--sure=2.5]
// Her parçadaki kelimeler çıktı zamanına taşınır: çıktı = kelime.başla − parça.başla + parça.ofset
// Dökümler <transcripts>/<kaynak anahtarı>.json adıyla aranır (ör. C01.json).
import fs from 'node:fs';
import path from 'node:path';
import { dosyadanKelimeler } from './dokum.mjs';

const args = process.argv.slice(2);
const oI = args.indexOf('-o');
const cikti = oI >= 0 ? args[oI + 1] : null;
const [edlYol, dokumDir] = args.filter((a, i) => !a.startsWith('--') && a !== '-o' && i !== oI + 1);
const maxKarakter = Number(args.find((a) => a.startsWith('--karakter='))?.slice(11) ?? 32);
const maxSure = Number(args.find((a) => a.startsWith('--sure='))?.slice(7) ?? 2.5);
if (!edlYol || !dokumDir || !cikti) {
  console.error('Kullanım: node altyazi.mjs edl.json <transcripts klasörü> -o altyazi.srt [--karakter=32] [--sure=2.5]');
  process.exit(1);
}

const edl = JSON.parse(fs.readFileSync(edlYol, 'utf8'));
const onbellek = new Map();
const dokum = (kaynak) => {
  if (!onbellek.has(kaynak)) {
    const yol = path.join(dokumDir, `${kaynak}.json`);
    if (!fs.existsSync(yol)) throw new Error(`Döküm yok: ${yol}`);
    onbellek.set(kaynak, dosyadanKelimeler(yol));
  }
  return onbellek.get(kaynak);
};

// 1) Kelimeleri çıktı zaman çizelgesine taşı.
const zaman = [];
let ofset = 0;
for (const r of edl.ranges) {
  for (const k of dokum(r.source)) {
    // Kelimenin ortası parçanın içindeyse al; kenarlar parçaya kırpılır.
    const orta = (k.start + k.end) / 2;
    if (orta < r.start || orta > r.end) continue;
    zaman.push({
      text: k.text,
      start: Math.max(k.start, r.start) - r.start + ofset,
      end: Math.min(k.end, r.end) - r.start + ofset,
    });
  }
  ofset += r.end - r.start;
}

// 2) Kelimeleri kısa, okunur satırlara grupla. Noktalamada ve uzun duraklamada böl.
const ipuclari = [];
for (const k of zaman) {
  const son = ipuclari[ipuclari.length - 1];
  const sigar =
    son &&
    (son.text + ' ' + k.text).length <= maxKarakter &&
    k.end - son.start <= maxSure &&
    k.start - son.end < 0.6 &&
    !/[.!?…]$/.test(son.text);
  if (sigar) {
    son.text += ' ' + k.text;
    son.end = k.end;
  } else ipuclari.push({ ...k });
}

const srtZaman = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const srt = ipuclari
  .map((c, i) => `${i + 1}\n${srtZaman(c.start)} --> ${srtZaman(Math.max(c.end, c.start + 0.3))}\n${c.text}\n`)
  .join('\n');

fs.mkdirSync(path.dirname(path.resolve(cikti)), { recursive: true });
fs.writeFileSync(cikti, srt);
console.log(`${ipuclari.length} altyazı satırı, ${ofset.toFixed(2)} sn → ${cikti}`);
