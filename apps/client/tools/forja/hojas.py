# Lays the photographs of objetos.py out in sheets and writes down where each one is.
#   python tools/forja/hojas.py <folder of photographs>   -> public/realm/ui/{piezas,focos,balas,crestas}.webp, src/realm/ui/art.ts
import sys
from pathlib import Path
from PIL import Image
src = Path(sys.argv[1]); root = Path(__file__).resolve().parents[2]; out = root / 'public/realm/ui'
PIECES = 'sword axe staff bow spear pick shieldi helm amulet ring flask coins logs ingots boots flag house wall gate barricade spikes brazier ballista platform ramp guardian0 guardian1 guardian2 berserker0 berserker1 berserker2 arcanist0 arcanist1 arcanist2'.split(); FOCI = 'colmillo enjambre trueno rugido ojo aliento'.split(); HEROES = 'guardian berserker arcanist'.split()
def sheet(name, files, w, h, cols, q=84):
    rows = -(-len(files) // cols); s = Image.new('RGBA', (w * cols, h * rows))
    for i, f in enumerate(files): s.paste(Image.open(src / f'{f}.png').convert('RGBA').resize((w, h), Image.LANCZOS), (i % cols * w, i // cols * h))
    s.save(out / f'{name}.webp', quality=q, alpha_quality=88, method=6); print(name, s.size, (out / f'{name}.webp').stat().st_size // 1024, 'KB'); return rows
rows = sheet('piezas', PIECES, 160, 160, 8); sheet('focos', FOCI, 640, 300, 1, 86); sheet('balas', [*('b_' + f for f in FOCI), 'spent'], 48, 104, 7); sheet('crestas', ['crest_' + h for h in HEROES], 240, 240, 3)
(root / 'src/realm/ui/art.ts').write_text(f"""// Written by tools/forja/hojas.py: the photographs of things and where each one lies in its sheet.
import type {{ GunId }} from '../game/guns.js';
import type {{ HeroId }} from '../game/defs.js';

const PIECES = {PIECES}, FOCI = {FOCI};
export const WEAPON: Record<HeroId, string> = {{ guardian: 'sword', berserker: 'axe', arcanist: 'staff' }};
/** Photograph of a thing, as big as the letters around it unless told otherwise. */
export const art = (n: string, cls = '') => {{ const i = PIECES.indexOf(n); return `<i class="art ${{cls}}" style="--x:${{i % 8}};--y:${{Math.floor(i / 8)}}" aria-hidden="true"></i>`; }};
/** Photograph of a focus from its left side. */
export const gun = (id: GunId | string, cls = '') => `<i class="shot ${{cls}}" style="--y:${{FOCI.indexOf(id)}}" aria-hidden="true"></i>`;
/** Place of its cartridge in the sheet. */
export const shell = (id: GunId | string) => FOCI.indexOf(id);
""".replace("['", "['").replace('"', '"'), encoding='utf8'); print('rows', rows)
