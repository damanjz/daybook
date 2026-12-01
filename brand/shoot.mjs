// Screenshot a local HTML file. Usage: node brand/shoot.mjs <file> <out.png> [width] [height] [scale]
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, ROOT } from '../tests/_env.mjs';
const [, , file, out, w = '1500', h = '1000', scale = '1'] = process.argv;
const b = await launch();
const p = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale })).newPage();
await p.goto(pathToFileURL(path.join(ROOT, file)).href); await p.waitForTimeout(400);
await p.screenshot({ path: path.join(ROOT, out), fullPage: true });
await b.close();
