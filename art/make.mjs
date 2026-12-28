// 画出纸张用的图片：node art/make.mjs ../perfree-dock/target/ext-kit/svg2img.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const tool = path.resolve(process.argv[2]), root = path.resolve(import.meta.dirname, '..'), tmp = path.join(root, 'dist');
fs.mkdirSync(tmp, { recursive: true });
const make = (name, size, svg) => {
  const f = path.join(tmp, name + '.svg');
  fs.writeFileSync(f, svg);
  execFileSync(process.execPath, [tool, f, path.join(root, name + '.png'), String(size)]);
  fs.unlinkSync(f);
};
const xmlns = 'xmlns="http://www.w3.org/2000/svg"';

// 影子：画布只会把图片拉成任意长宽，所以按三种长宽比各画一张，再压成正方形。留边和 main.js 的 L、T、B 一致
const [L, T, B] = [22, 16, 30];
[0.75, 1.1, 1.6].forEach((k, i) => {
  const w = 230, h = w * k, W = w + L * 2, H = h + T + B, y = T + h;
  make(`shade${i + 1}`, 256, `<svg ${xmlns} viewBox="0 0 ${W} ${H}" width="256" height="256" preserveAspectRatio="none">
<filter id="a" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.8"/></filter>
<path filter="url(#a)" fill="#0B1020" fill-opacity=".34" d="M${L + 5} ${T + 12}H${L + w - 5}L${L + w + 1} ${y + 9}Q${L + w / 2} ${y - 1} ${L - 1} ${y + 9}Z"/>
<path filter="url(#b)" fill="#0B1020" fill-opacity=".30" d="M${L + 1} ${T + 2}H${L + w - 1}V${y + 1.5}H${L + 1}Z"/></svg>`);
});

// 折角：翻起来的那一小块，每种纸一格，前六格浅色、后六格深色，顺序和 main.js 的 PAPER 一样
const flap = ['#F4D45C', '#F6A9BA', '#97C8F3', '#A9D68D', '#C2B1F1', '#E2DBCB', '#7A672E', '#7E4354', '#376088', '#4A6A3D', '#5C4E88', '#56565D'];
const cell = (c, i) => `<g transform="translate(${(i % 4) * 32} ${Math.floor(i / 4) * 32})">
<path filter="url(#s)" fill="#000" fill-opacity=".30" d="M7 27L4.5 8Q4.5 4.5 8 4.5L27 7Z"/>
<path fill="${c}" d="M5.4 28.4V9Q5.4 5.4 9 5.4H28.4Z"/><path fill="url(#g)" d="M5.4 28.4V9Q5.4 5.4 9 5.4H28.4Z"/></g>`;
make('fold', 512, `<svg ${xmlns} viewBox="0 0 128 96" width="128" height="96">
<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4"/></filter>
<linearGradient id="g" x1="6" y1="6" x2="17.5" y2="17.5" gradientUnits="userSpaceOnUse"><stop stop-color="#000" stop-opacity=".05"/><stop offset=".55" stop-color="#fff" stop-opacity=".10"/><stop offset="1" stop-color="#fff" stop-opacity=".42"/></linearGradient>
${flap.map(cell).join('\n')}</svg>`);

// 纸的上沿稍暗，像背胶那一条
make('sheen', 128, `<svg ${xmlns} viewBox="0 0 10 10" width="10" height="10"><linearGradient id="g" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".085"/><stop offset=".5" stop-color="#000" stop-opacity=".03"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><path fill="url(#g)" d="M0 0H10V10H0Z"/></svg>`);

// 胶带两头是锯齿
const teeth = (x, down) => Array.from({ length: 7 }, (_, i) => `L${x + (i % 2 ? (down ? -2 : 2) : 0)} ${(down ? 37 + i * 22 / 6 : 59 - i * 22 / 6).toFixed(2)}`).join('');
make('tape', 256, `<svg ${xmlns} viewBox="0 0 96 96" width="96" height="96">
<filter id="s" x="-20%" y="-60%" width="140%" height="240%"><feGaussianBlur stdDeviation="1.3"/></filter>
<linearGradient id="g" x2="0" y2="1"><stop stop-color="#FFFDF4" stop-opacity=".74"/><stop offset=".45" stop-color="#F3EDDA" stop-opacity=".58"/><stop offset="1" stop-color="#E6DEC6" stop-opacity=".70"/></linearGradient>
<g transform="rotate(-3.5 48 48)"><path filter="url(#s)" fill="#000" fill-opacity=".20" d="M12 39H84V60.5H12Z"/>
<path fill="url(#g)" d="M10 37${teeth(86, true)}${teeth(10, false)}Z"/>
<path stroke="#fff" stroke-opacity=".5" stroke-width=".7" d="M11 37.6H85"/><path stroke="#fff" stroke-opacity=".18" stroke-width="1.2" d="M26 38V58M33 38V58M61 38V58"/></g></svg>`);

make('pin', 128, `<svg ${xmlns} viewBox="0 0 40 40" width="40" height="40">
<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.7"/></filter>
<radialGradient id="g" cx=".36" cy=".3" r=".8"><stop stop-color="#FF9B8C"/><stop offset=".45" stop-color="#EE4B45"/><stop offset="1" stop-color="#B3222B"/></radialGradient>
<radialGradient id="h" cx=".4" cy=".34" r=".75"><stop stop-color="#FFB3A6"/><stop offset=".5" stop-color="#F25A52"/><stop offset="1" stop-color="#C92F35"/></radialGradient>
<ellipse filter="url(#s)" cx="22.5" cy="25" rx="9" ry="7.5" fill="#000" fill-opacity=".42"/>
<circle cx="20" cy="20" r="9.2" fill="url(#g)"/><circle cx="19.2" cy="18.6" r="5.9" fill="#8F1820" fill-opacity=".35"/><circle cx="18.8" cy="17.8" r="5.7" fill="url(#h)"/><ellipse cx="17" cy="15.6" rx="2" ry="1.4" fill="#fff" fill-opacity=".75"/></svg>`);
