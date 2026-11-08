// home-claude-paths.js - lets a sim written in the old container run here.
//
// 55 sims in this directory open files at /home/claude/... - the container
// they were written in - and on this machine they had silently stopped
// testing anything: they exited on ENOENT before asserting a thing (CLAUDE.md,
// "Measured 7 Oct"). Among them were the guards for Needs filing, search,
// edit and delete, and every screen rendering - the very things dan found
// broken on 7-8 Nov. Each of those sims now starts with
//
//     require('./home-claude-paths');
//
// which points the old addresses at today's files, so the sim runs unchanged
// against the real product. Nothing is written into the repo: the extracted
// scripts and anything a sim writes go to the system temp directory.
//
// The map, old -> now:
//   /home/claude/app/index.html, .../app/respond.html     web/
//   /home/claude/respond/respond.html                     web/respond.html
//   /home/claude/collections/web/collection.html          web/collection.html
//   /home/claude/sim/app_script.js                        index.html's script, extracted
//   /home/claude/respond/respond_script.js, sims/...      respond.html's script, extracted
//   /home/claude/fx-out/supabase/...                      supabase/...
//   /home/claude/functions/<name>.sql                     supabase/migrations/ or migrations/
//   /home/claude/functions/...                            supabase/functions/...
//   /home/claude/sim/<file>                               simulation_suite/<file> (fixtures)
// Windows turns a joined '/home/claude/x' into 'C:\home\claude\x'; both forms map.
const fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'trustnet-home-claude');
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });

const extract = (page, out) => {
  const f = path.join(TMP, out);
  const s = fs.readFileSync(path.join(REPO, 'web', page), 'utf8');
  const blocks = s.match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g) || [];
  const b = blocks.map((x) => x.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '')).sort((a, c) => c.length - a.length)[0] || '';
  fs.writeFileSync(f, b);   // fresh every run: the page may have changed
  return f;
};
const sqlFile = (name) => {
  for (const d of [path.join(REPO, 'supabase', 'migrations'), path.join(REPO, 'migrations')]) {
    const f = path.join(d, name); if (fs.existsSync(f)) return f;
  }
  return path.join(REPO, 'supabase', 'migrations', name);
};
const extracted = {};
function map(p) {
  if (typeof p !== 'string') return p;
  let q = p.replace(/\\/g, '/');
  if (/^[A-Za-z]:\/home\/claude/.test(q)) q = q.replace(/^[A-Za-z]:/, '');
  if (q.indexOf('/home/claude') !== 0) return p;
  const r = q.replace(/^\/home\/claude\/?/, '');
  if (r === 'app/index.html') return path.join(REPO, 'web', 'index.html');
  if (r === 'app/respond.html' || r === 'respond/respond.html') return path.join(REPO, 'web', 'respond.html');
  if (r === 'collections/web/collection.html') return path.join(REPO, 'web', 'collection.html');
  if (r === 'sim/app_script.js') return extracted.app || (extracted.app = extract('index.html', 'app_script.js'));
  if (r === 'respond/respond_script.js' || r === 'sims/respond_script.js') return extracted.respond || (extracted.respond = extract('respond.html', 'respond_script.js'));
  if (r.indexOf('fx-out/') === 0) return path.join(REPO, r.slice('fx-out/'.length));
  if (/^functions\/[^/]+\.sql$/.test(r)) return sqlFile(r.slice('functions/'.length));
  if (r.indexOf('functions/') === 0) return path.join(REPO, 'supabase', r);
  if (r.indexOf('app/') === 0) return path.join(REPO, 'web', r.slice(4));
  if (/^sims?\//.test(r)) {
    const inSuite = path.join(__dirname, r.replace(/^sims?\//, ''));
    return fs.existsSync(inSuite) ? inSuite : path.join(TMP, r.replace(/[\/\\]/g, '_'));
  }
  return path.join(TMP, r.replace(/[\/\\]/g, '_'));
}
const realWrite = fs.writeFileSync;
for (const fn of ['readFileSync', 'existsSync', 'readdirSync', 'statSync', 'lstatSync', 'accessSync', 'openSync', 'createReadStream', 'mkdirSync']) {
  const orig = fs[fn]; if (!orig) continue;
  fs[fn] = function (p, ...rest) { return orig.call(fs, map(p), ...rest); };
}
// A revived sim must not change the product: a write that maps into web/ goes to TMP.
fs.writeFileSync = function (p, ...rest) {
  let m = map(p);
  if (typeof m === 'string' && path.resolve(m).indexOf(path.join(REPO, 'web')) === 0) m = path.join(TMP, 'w_' + path.basename(m));
  return realWrite.call(fs, m, ...rest);
};
module.exports = { map };
