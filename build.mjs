// node build.mjs → writes index.html: one self-contained file that opens by double-click.
import fs from 'node:fs';
import path from 'node:path';
const rd = f => fs.readFileSync(path.join(import.meta.dirname, f), 'utf8');
const names = s => s.replace(/(\w+) as (\w+)/g, '$1: $2');
// Turn an ES module into a function body: imports become destructuring, exports become a returned object.
function wrap(src, imports) {
  const outs = [];
  src = src.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';/gm, (_, n, f) => `const {${names(n)}} = ${imports[f]};`)
    .replace(/^export\s*\{([^}]*)\}\s*from\s*'([^']+)';/gm, (_, n, f) => { outs.push('...' + imports[f]); return ''; })
    .replace(/^export\s*\{([^}]*)\};/gm, (_, n) => { outs.push(n.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(/\s+as\s+/); return b ? `${b}: ${a}` : a; }).join(', ')); return ''; });
  if (/^(import|export)\s/m.test(src)) throw new Error('unhandled import/export');
  return `(() => {\n${src}\nreturn { ${outs.join(', ')} };\n})()`;
}
const js = `const THREE_CORE = ${wrap(rd('vendor/three.core.js'), {})};
const THREE = ${wrap(rd('vendor/three.module.js'), { './three.core.js': 'THREE_CORE' })};
const { OrbitControls } = ${wrap(rd('vendor/OrbitControls.js'), { three: 'THREE' })};`;
const parts = {
  STYLE: rd('src/style.css'), LIBS: js, STORY: rd('src/story.js'), APP: rd('src/app.js'),
  META: rd('data/plates.json').replace(/</g, '\\u003c'), BIN: fs.readFileSync(path.join(import.meta.dirname, 'data/plates.bin')).toString('base64'),
  FUTURE: fs.readFileSync(path.join(import.meta.dirname, 'data/future.bin')).toString('base64'),
  RELIEF: fs.readFileSync(path.join(import.meta.dirname, 'data/relief.bin')).toString('base64'),
};
for (const k of ['LIBS', 'STORY', 'APP']) if (/<\/script/i.test(parts[k])) throw new Error('</script in ' + k);
const html = rd('src/index.template.html').replace(/\{\{(\w+)\}\}/g, (_, k) => parts[k]);
fs.writeFileSync(path.join(import.meta.dirname, 'index.html'), html);
console.log('index.html', (html.length / 1048576).toFixed(2), 'MB');
