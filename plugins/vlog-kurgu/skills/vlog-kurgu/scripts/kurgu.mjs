// EDL'den kurgu: parça parça çıkarır (renk + 30 ms ses geçişi), kayıpsız birleştirir, ses seviyesini ayarlar.
//   node kurgu.mjs edl.json -o cikti.mp4 [--ffmpeg=<yol>] [--onizleme]
// Ham dosyalar değişmez. Ara parçalar çıktının yanındaki parcalar/ klasörüne yazılır.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const edlYol = args.find((a) => a.endsWith('.json'));
const oI = args.indexOf('-o');
const cikti = oI >= 0 ? args[oI + 1] : null;
const FF = args.find((a) => a.startsWith('--ffmpeg='))?.slice(9) ?? process.env.FFMPEG ?? 'ffmpeg';
const onizleme = args.includes('--onizleme');
if (!edlYol || !cikti) {
  console.error('Kullanım: node kurgu.mjs edl.json -o cikti.mp4 [--ffmpeg=<yol>] [--onizleme]');
  process.exit(1);
}
if (spawnSync(FF, ['-version']).error) {
  console.error(`ffmpeg bulunamadı (${FF}). Kurun ya da --ffmpeg=<yol> verin.`);
  process.exit(1);
}

const edl = JSON.parse(fs.readFileSync(edlYol, 'utf8'));
const edlDir = path.dirname(path.resolve(edlYol));
const fps = edl.fps ?? 30;
const [W, H] = edl.size ?? [1080, 1920];
const [oW, oH] = onizleme ? [Math.round(W / 4) * 2, Math.round(H / 4) * 2] : [W, H];
const parcaDir = path.join(path.dirname(path.resolve(cikti)), 'parcalar');
fs.mkdirSync(parcaDir, { recursive: true });
const FADE = 0.03;

const parcalar = [];
let beklenen = 0;
edl.ranges.forEach((r, i) => {
  const kaynakAdi = edl.sources[r.source];
  const kaynak = kaynakAdi && path.resolve(edlDir, kaynakAdi);
  if (!kaynak || !fs.existsSync(kaynak)) throw new Error(`Kaynak yok: ${r.source} -> ${kaynakAdi}`);
  const sure = r.end - r.start;
  if (sure <= 2 * FADE) throw new Error(`Parça ${i} çok kısa: ${sure} sn`);
  const vf = [r.vf, edl.grade, `scale=${oW}:${oH}`, `fps=${fps}`, 'format=yuv420p'].filter(Boolean).join(',');
  const af = [r.af, `afade=t=in:st=0:d=${FADE}`, `afade=t=out:st=${(sure - FADE).toFixed(3)}:d=${FADE}`]
    .filter(Boolean)
    .join(',');
  const p = path.join(parcaDir, `p${String(i).padStart(3, '0')}.mp4`);
  execFileSync(FF, [
    '-y', '-v', 'error', '-ss', String(r.start), '-t', sure.toFixed(3), '-i', kaynak,
    '-vf', vf, '-af', af,
    '-c:v', 'libx264', '-preset', onizleme ? 'veryfast' : 'medium', '-crf', onizleme ? '24' : '16',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', p,
  ]);
  parcalar.push(p);
  beklenen += sure;
  console.log(`parça ${i + 1}/${edl.ranges.length}: ${r.source} ${r.start}–${r.end} ${r.beat ?? ''}`);
});

const liste = path.join(parcaDir, 'liste.txt');
fs.writeFileSync(liste, parcalar.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
const ara = path.join(parcaDir, 'birlesik.mp4');
execFileSync(FF, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', liste, '-c', 'copy', '-movflags', '+faststart', ara]);
execFileSync(FF, [
  '-y', '-v', 'error', '-i', ara, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
  '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', cikti,
]);

const s = spawnSync(FF, ['-hide_banner', '-i', cikti, '-af', 'ebur128=peak=true', '-f', 'null', '-'], {
  encoding: 'utf8',
  maxBuffer: 1 << 28,
}).stderr;
const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(s);
const gercek = dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : 0;
const ozet = s.slice(s.lastIndexOf('Summary:'));
console.log(
  `Süre: ${gercek.toFixed(2)} sn (EDL ${beklenen.toFixed(2)} sn). Ses: ${/I:\s+(-?[\d.]+) LUFS/.exec(ozet)?.[1]} LUFS, ` +
    `tepe ${/Peak:\s+(-?[\d.]+) dBFS/.exec(ozet)?.[1]} dBFS (ölçüldü, dinlenmedi).`,
);
if (Math.abs(gercek - beklenen) > 0.15) {
  console.error('HATA: Süre EDL ile uyuşmuyor.');
  process.exitCode = 2;
}
console.log(`Çıktı: ${cikti}`);
