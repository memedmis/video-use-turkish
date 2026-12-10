// Kelime düzeyindeki dökümleri ajanın okuyacağı kısa biçime paketler.
//   node paketle.mjs <transcripts klasörü | döküm.json ...> -o takes_packed.md [--bosluk=0.5]
// Çıktı:  ## C01 (43.0 sn, 8 öbek)
//         [002.52-005.36] cümle
//         … sessizlik 1.8 sn
import fs from 'node:fs';
import path from 'node:path';
import { dosyadanKelimeler, sn } from './dokum.mjs';

const args = process.argv.slice(2);
const oI = args.indexOf('-o');
const cikti = oI >= 0 ? args[oI + 1] : null;
const bosluk = Number(args.find((a) => a.startsWith('--bosluk='))?.slice(9) ?? 0.5);
const girdiler = args.filter((a, i) => !a.startsWith('--') && a !== '-o' && i !== oI + 1);
if (!girdiler.length || !cikti) {
  console.error('Kullanım: node paketle.mjs <transcripts klasörü | döküm.json ...> -o takes_packed.md [--bosluk=0.5]');
  process.exit(1);
}

const dosyalar = girdiler.flatMap((g) =>
  fs.statSync(g).isDirectory()
    ? fs.readdirSync(g).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(g, f))
    : [g],
);

const satirlar = [];
for (const dosya of dosyalar) {
  const ad = path.basename(dosya, '.json');
  const ks = dosyadanKelimeler(dosya);
  const obekler = [];
  for (const k of ks) {
    const son = obekler[obekler.length - 1];
    if (son && k.start - son.end < bosluk) {
      son.text += ' ' + k.text;
      son.end = k.end;
    } else obekler.push({ ...k });
  }
  const sure = ks.length ? ks[ks.length - 1].end : 0;
  satirlar.push(`## ${ad} (${sure.toFixed(1)} sn, ${obekler.length} öbek)`, '');
  obekler.forEach((o, i) => {
    satirlar.push(`[${sn(o.start)}-${sn(o.end)}] ${o.text}`);
    const sonraki = obekler[i + 1];
    if (sonraki && sonraki.start - o.end >= 1.5) satirlar.push(`… sessizlik ${(sonraki.start - o.end).toFixed(1)} sn`);
  });
  satirlar.push('');
}

fs.mkdirSync(path.dirname(path.resolve(cikti)), { recursive: true });
fs.writeFileSync(cikti, satirlar.join('\n'));
console.log(`${dosyalar.length} döküm paketlendi → ${cikti}`);
