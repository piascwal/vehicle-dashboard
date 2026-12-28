/* Enregistre les répliques de js/repliques.js dans voix/*.mp3.
   Il faut pico2wave (paquet libttspico-utils) et ffmpeg.
   Usage : node outils/voix.mjs */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const window = {};
new Function('window', readFileSync(join(racine, 'js/repliques.js'), 'utf8'))(window);

const dossier = join(racine, 'voix');
mkdirSync(dossier, { recursive: true });
const repliques = Object.values(window.REPLIQUES).flat();
const attendus = new Set(repliques.map(([id]) => id + '.mp3'));
for (const f of readdirSync(dossier)) if (f.endsWith('.mp3') && !attendus.has(f)) rmSync(join(dossier, f));

const tmp = mkdtempSync(join(tmpdir(), 'voix-'));
for (const [id, , texte] of repliques) {
  const wav = join(tmp, id + '.wav');
  execFileSync('pico2wave', ['-l', 'fr-FR', '-w', wav, texte]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav,
    '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5',
    '-ar', '22050', '-ac', '1', '-b:a', '48k', join(dossier, id + '.mp3')]);
}
rmSync(tmp, { recursive: true });
console.log(repliques.length + ' répliques enregistrées');
