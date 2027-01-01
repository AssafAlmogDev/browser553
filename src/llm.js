'use strict';
// Finds and runs AI models on this PC: AI apps you already have, or model files with the free llama.cpp engine,
// which can use graphics cards from NVIDIA, AMD and Intel. Online services are only used if you add your own key for one.
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net'), crypto = require('crypto'), { spawn, execFile } = require('child_process'), { safeStorage } = require('electron');
const { untar } = require('./files');
const GB = 1e9, env = (k) => process.env[k] || '', home = (...p) => path.join(os.homedir(), ...p);
const run = (f, a, ms = 8000) => new Promise((r) => execFile(f, a, { windowsHide: true, timeout: ms, maxBuffer: 5e6 }, (e, o) => r(e ? '' : String(o))));
const sys = (f) => path.join(env('SystemRoot') || 'C:\\Windows', 'System32', f);

// The engine: one fixed build, checked against its fingerprint before it is ever started.
const ENGINE = { build: 'b13805', url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13805/llama-b13805-bin-win-vulkan-x64.zip', size: 31227265, sha: 'e1a5108f431c6aa7547f0b26a6470044854f774dbb8fc7f61ae4b87241736241' };
const hf = (repo, commit, name) => `https://huggingface.co/${repo}/resolve/${commit}/${name}`;
// Free models that can use tools, smallest first. need = memory for the model and a normal chat.
const MODELS = [
  { id: 'qwen3.5-0.8b', name: 'Qwen 3.5 0.8B', say: 'Tiny and quick. Fine for chat and one simple step.', size: 532517120, sha: 'bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517', url: hf('unsloth/Qwen3.5-0.8B-GGUF', '6ab461498e2023f6e3c1baea90a8f0fe38ab64d0', 'Qwen3.5-0.8B-Q4_K_M.gguf') },
  { id: 'qwen3.5-2b', name: 'Qwen 3.5 2B', say: 'Small. Handles short tasks with a few steps.', size: 1280835840, sha: 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223', url: hf('unsloth/Qwen3.5-2B-GGUF', 'f6d5376be1edb4d416d56da11e5397a961aca8ae', 'Qwen3.5-2B-Q4_K_M.gguf') },
  { id: 'qwen3.5-4b', name: 'Qwen 3.5 4B', say: 'The smallest one that is good at using websites step by step.', size: 2740937888, sha: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4', url: hf('unsloth/Qwen3.5-4B-GGUF', 'e87f176479d0855a907a41277aca2f8ee7a09523', 'Qwen3.5-4B-Q4_K_M.gguf') },
  { id: 'gemma-4-e4b', name: 'Gemma 4 E4B', say: 'Good at writing and many languages.', size: 4977171584, sha: '85a896a047553e842f25297ee5b031d64ff30147d9c4af17b1e4b394cd1fab87', url: hf('unsloth/gemma-4-E4B-it-GGUF', 'bfc15c382204943c3a8fff0c750b94ae2364d7a3', 'gemma-4-E4B-it-Q4_K_M.gguf') },
  { id: 'qwen3.5-9b', name: 'Qwen 3.5 9B', say: 'Strong all-rounder: websites, code and longer tasks.', size: 5680522464, sha: '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8', url: hf('unsloth/Qwen3.5-9B-GGUF', '3885219b6810b007914f3a7950a8d1b469d598a5', 'Qwen3.5-9B-Q4_K_M.gguf') },
  { id: 'gpt-oss-20b', name: 'GPT-OSS 20B', say: 'Clever, and quick for its size.', size: 11624759488, moe: true, sha: 'c27536640e410032865dc68781d80a08b98f8db5e93575919af8ccc0568aeb4f', url: hf('unsloth/gpt-oss-20b-GGUF', 'd449b42d93e1c2c7bda5312f5c25c8fb91dfa9b4', 'gpt-oss-20b-Q4_K_M.gguf') },
  { id: 'qwen3.6-27b', name: 'Qwen 3.6 27B', say: 'For big graphics cards. Very good at code and long tasks.', size: 16817244384, sha: '5ed60d0af4650a854b1755bd392f9aef4872643dc25a254bc68043fa638392a0', url: hf('unsloth/Qwen3.6-27B-GGUF', '82d411acf4a06cfb8d9b073a5211bf410bfc29bf', 'Qwen3.6-27B-Q4_K_M.gguf') },
  { id: 'qwen3.6-35b', name: 'Qwen 3.6 35B', say: 'Very capable. Uses only a part of itself at a time, so it stays quick.', size: 22134528992, moe: true, sha: 'ac0e2c1189e055faa36eff361580e79c5bd6f8e76bffb4ce547f167d53e31a61', url: hf('unsloth/Qwen3.6-35B-A3B-GGUF', 'a483e9e6cbd595906af30beda3187c2663a1118c', 'Qwen3.6-35B-A3B-UD-Q4_K_M.gguf') },
];
// Other AI apps, by the address they normally answer on. All but Ollama speak the same language.
const APPS = [['LM Studio', 1234], ['Jan', 1337], ['GPT4All', 4891], ['KoboldCpp', 5001], ['Text generation web UI', 5000], ['llama.cpp', 8080], ['vLLM', 8000], ['Llamafile', 8081]];
// Only this PC and your own network, so a chat can't end up on the internet by mistake.
const nearby = (u) => { try { const x = new URL(u), h = x.hostname; return /^https?:$/.test(x.protocol) && (/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(h) || h.endsWith('.local')); } catch { return false; } };
const niceName = (f) => path.basename(f).replace(/\.gguf$/i, '').replace(/-0000\d-of-\d+$/, '');
const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

// Online services that speak the same language. Chats with these leave the PC, and the page says so.
const CLOUD = { groq: ['Groq', 'https://api.groq.com/openai/v1', 'https://console.groq.com/keys'], openai: ['OpenAI', 'https://api.openai.com/v1', 'https://platform.openai.com/api-keys'], anthropic: ['Anthropic', 'https://api.anthropic.com/v1', 'https://console.anthropic.com/settings/keys'], gemini: ['Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', 'https://aistudio.google.com/apikey'], openrouter: ['OpenRouter', 'https://openrouter.ai/api/v1', 'https://openrouter.ai/keys'], mistral: ['Mistral', 'https://api.mistral.ai/v1', 'https://console.mistral.ai/api-keys'], deepseek: ['DeepSeek', 'https://api.deepseek.com/v1', 'https://platform.deepseek.com/api_keys'], xai: ['xAI', 'https://api.x.ai/v1', 'https://console.x.ai'], cerebras: ['Cerebras', 'https://api.cerebras.ai/v1', 'https://cloud.cerebras.ai'] };
const NOCHAT = /embed|whisper|tts|speech|audio|transcri|guard|moderation|dall-e|image|imagen|veo|sora|rerank|ocr|realtime|orpheus/i;
class Llm {
  constructor(ctx, dir) { this.ctx = ctx; this.dir = dir; this.jobs = new Map(); this.found = null; this.noTools = new Set(); this.can = new Map(); }
  get s() { return this.ctx.settings.data; }
  get models() { return this.s.aiModelDir || path.join(this.dir, 'models'); }
  get exe() { return this.engineExe || path.join(this.dir, 'engine-' + ENGINE.build, 'llama-server.exe'); }
  // ---- your own keys for online services, encrypted for this Windows account. Pages only learn which ones exist ----
  get keyFile() { return path.join(path.dirname(this.dir), 'ai-keys.bin'); }
  get keys() { if (!this.kept) { this.kept = {}; try { if (fs.existsSync(this.keyFile)) this.kept = JSON.parse(safeStorage.decryptString(fs.readFileSync(this.keyFile))); } catch {} } return this.kept; }
  saveKeys() { if (!Object.keys(this.keys).length) return fs.rmSync(this.keyFile, { force: true }); if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows encryption is unavailable, so the key can’t be kept safely.'); fs.writeFileSync(this.keyFile + '.tmp', safeStorage.encryptString(JSON.stringify(this.keys))); fs.renameSync(this.keyFile + '.tmp', this.keyFile); }
  cloudList() { return Object.entries(CLOUD).map(([id, [name, , site]]) => ({ id, name, site, have: !!this.keys[id] })); }
  // Goes the same way as your browsing, so a hidden IP address stays hidden, and without any cookies.
  cloudFetch(u, o) { return (this.testCloud || ((a, b) => this.ctx.session.fetch(a, b)))(u, { ...o, credentials: 'omit' }); }
  heads(id, key) { return { Authorization: 'Bearer ' + key, ...(id === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : {}) }; }
  async cloudModels(id, k) {
    const r = await this.cloudFetch(k.url + '/models', { headers: this.heads(id, k.key), redirect: 'error', signal: AbortSignal.timeout(12000) }).catch(() => { throw new Error(`${k.name} didn’t answer. Are you online?`); }); if (r.status === 401 || r.status === 403 || (r.status === 400 && id === 'gemini')) throw new Error(`${k.name} doesn’t accept this key.`); if (!r.ok) throw new Error(`${k.name} answered ${r.status}.`);
    const l = (await r.json()).data; if (!Array.isArray(l)) throw new Error('That address doesn’t work like an AI service.'); return l.filter((m) => m?.id && !NOCHAT.test(m.id)).map((m) => ({ id: String(m.id), name: String(m.id).replace(/^models\//, '') })).sort((a, b) => a.name.localeCompare(b.name));
  }
  async addKey(id, key, at) {
    key = String(key || '').trim(); if (!/^[\x21-\x7e]{8,400}$/.test(key)) throw new Error('That doesn’t look like a key.'); let k;
    if (id === 'own') { let u; try { u = new URL(String(at).trim()); } catch { throw new Error('Write the full address, such as https://api.example.com/v1.'); } if (u.protocol !== 'https:' || u.username || u.search) throw new Error('The address has to start with https://, so nobody can read your key on the way.'); id = 'own-' + u.host; k = { name: u.host, url: u.href.replace(/\/+$/, ''), key }; }
    else { if (!Object.hasOwn(CLOUD, id)) throw new Error('Unknown service.'); k = { name: CLOUD[id][0], url: CLOUD[id][1], key }; }
    const models = await this.cloudModels(id, k); if (id === 'openrouter') { const r = await this.cloudFetch(k.url + '/key', { headers: this.heads(id, key), signal: AbortSignal.timeout(12000) }).catch(() => null); if (r && r.status === 401) throw new Error('OpenRouter doesn’t accept this key.'); } if (!models.length) throw new Error('This service has no chat models for you.'); this.keys[id] = k; this.saveKeys(); return this.scan();
  }
  dropKey(id) { delete this.keys[id]; this.saveKeys(); if (this.s.aiModel?.source === 'cloud:' + id) this.ctx.set('aiModel', null); return this.scan(); }
  // ---- this PC ----
  async hardware() {
    if (this.hw) return this.hw; const cards = [];
    // Windows' own list has the real memory size, also for AMD and Intel.
    const out = await run(sys('reg.exe'), ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}', '/s', '/f', '*', '/v', 'HardwareInformation.qwMemorySize']);
    for (const m of out.matchAll(/^(HKEY\S+?\\\d{4})\s[\s\S]*?REG_QWORD\s+0x([0-9a-f]+)/gim)) { const n = /REG_SZ\s+(.+)/.exec(await run(sys('reg.exe'), ['query', m[1], '/v', 'DriverDesc'])); cards.push({ name: n ? n[1].trim() : 'Graphics card', memory: parseInt(m[2], 16) }); }
    cards.sort((a, b) => b.memory - a.memory); return (this.hw = { cards, gpu: cards[0] || null, ram: os.totalmem(), cpu: os.cpus()[0]?.model.trim() || '', cores: os.cpus().length });
  }
  // How a model would run here: on the card, shared with the processor, slowly, or not at all.
  async advise(size, moe) {
    const hw = await this.hardware(), v = hw.gpu ? hw.gpu.memory : 0, need = size * 1.12 + 0.7 * GB;
    if (need <= v * 0.97) return { fit: 'fast', say: 'Fits on your graphics card' };
    if (need > v * 0.8 + hw.ram * 0.62) return { fit: 'no', say: 'Too big for this PC' };
    if (need - v < hw.ram * 0.35 && (v > need * 0.45 || moe || size < 3 * GB)) return { fit: 'ok', say: v ? 'Shared between your graphics card and memory' : 'Runs on your processor' };
    return { fit: 'slow', say: 'Works, but slowly' };
  }
  async offers() {
    const l = await Promise.all(MODELS.map(async (m) => { const to = path.join(this.models, path.basename(m.url)); return { id: m.id, name: m.name, say: m.say, size: m.size, here: fs.existsSync(to), job: this.jobs.get(m.id)?.view || null, ...(await this.advise(m.size, m.moe)) }; }));
    // The best one is the biggest that runs well.
    const best = [...l].reverse().find((m) => m.fit === 'fast' && m.size > 2 * GB) || [...l].reverse().find((m) => m.fit === 'ok' && m.size < 7 * GB) || [...l].reverse().find((m) => m.fit === 'fast') || l[0]; best.best = true; return l;
  }
  // ---- looking for AI apps and model files ----
  async get(url, ms = 1500, o = {}) { const r = await fetch(url, { signal: AbortSignal.timeout(ms), redirect: 'error', ...o }); if (!r.ok) throw new Error('Answer ' + r.status); return r.json(); }
  get ollamaAt() { const h = env('OLLAMA_HOST').replace(/^https?:\/\//, '').replace(/^0\.0\.0\.0/, '127.0.0.1'), u = 'http://' + (h ? (/:\d+$/.test(h) ? h : h + ':11434') : '127.0.0.1:11434'); return this.testOllama || (nearby(u) ? u : 'http://127.0.0.1:11434'); }
  ollamaExe() { return [path.join(env('LOCALAPPDATA'), 'Programs/Ollama/ollama.exe'), path.join(env('ProgramFiles'), 'Ollama/ollama.exe')].find((f) => fs.existsSync(f)) || null; }
  lmsExe() { return [home('.lmstudio/bin/lms.exe'), home('.cache/lm-studio/bin/lms.exe')].find((f) => fs.existsSync(f)) || null; }
  // Models Ollama has on disk, so you can see them before it runs.
  async ollamaDisk() {
    const dir = path.join(env('OLLAMA_MODELS') || home('.ollama/models'), 'manifests'), out = [];
    const walk = async (d, parts) => { for (const e of await fs.promises.readdir(d, { withFileTypes: true }).catch(() => [])) { if (e.isDirectory() && parts.length < 5) await walk(path.join(d, e.name), [...parts, e.name]); else if (e.isFile()) try { const m = JSON.parse(await fs.promises.readFile(path.join(d, e.name), 'utf8')), n = [...parts, e.name], tag = n.pop(); out.push({ id: n.join('/').replace(/^registry\.ollama\.ai\/(library\/)?/, '') + ':' + tag, size: (m.layers || []).reduce((s, x) => s + x.size, 0) }); } catch {} } };
    await walk(dir, []); return out;
  }
  async scan(whole) {
    const src = [], add = (o) => src.push(o);
    const ollama = (async () => {
      try { const l = (await this.get(this.ollamaAt + '/api/tags')).models || []; add({ id: 'ollama', name: 'Ollama', kind: 'ollama', url: this.ollamaAt, on: true, models: l.filter((m) => !/embed/i.test(m.name)).map((m) => ({ id: m.name, name: m.name, size: m.size, tiny: tiny(m.name) })) }); }
      catch { if (this.ollamaExe()) add({ id: 'ollama', name: 'Ollama', kind: 'ollama', url: this.ollamaAt, on: false, start: true, models: (await this.ollamaDisk()).map((m) => ({ ...m, name: m.id, tiny: tiny(m.id) })) }); }
    })();
    const more = this.s.aiServers.filter(nearby).map((u) => [new URL(u).host, null, u.replace(/\/+$/, '').replace(/\/v1$/, '')]);
    const apps = (this.testApps || [...APPS, ...more]).map(async ([name, port, url]) => {
      const at = url || 'http://127.0.0.1:' + port;
      try { const l = (await this.get(at + '/v1/models')).data; if (!Array.isArray(l)) return; add({ id: at, name, kind: 'openai', url: at, on: true, models: l.filter((m) => !/embed/i.test(m.id)).map((m) => ({ id: String(m.id), name: niceName(String(m.id)) })) }); }
      catch { if (name === 'LM Studio' && this.lmsExe()) add({ id: at, name, kind: 'openai', url: at, on: false, start: true, models: [] }); }
    });
    const online = Object.entries(this.keys).map(async ([id, k]) => { try { add({ id: 'cloud:' + id, key: id, name: k.name, kind: 'cloud', on: true, models: await this.cloudModels(id, k) }); } catch (e) { add({ id: 'cloud:' + id, key: id, name: k.name, kind: 'cloud', on: false, error: e.message, models: [] }); } });
    const files = this.files(whole); await Promise.all([ollama, ...apps, ...online]); const f = await files; const card = (await this.hardware().catch(() => null))?.gpu?.memory || 0; for (const x of src) for (const m of x.models) if (m.size && m.size > Math.max(card * 1.6, 3e9)) m.slow = true;
    if (f.length) add({ id: 'file', name: 'Model files', kind: 'file', on: true, models: f });
    const order = ['ollama', 'openai', 'file', 'cloud']; src.sort((a, b) => b.on - a.on || order.indexOf(a.kind) - order.indexOf(b.kind)); return (this.found = src);
  }
  async files(whole) {
    const out = new Map(), skip = /^(windows|\$recycle\.bin|system volume information|node_modules|\.git|winsxs|programdata\\package cache)$/i; let seen = 0;
    const walk = async (d, deep) => {
      if (this.scanStop || seen > 400000) return; let l; try { l = await fs.promises.readdir(d, { withFileTypes: true }); } catch { return; } seen += l.length;
      for (const e of l) { const p = path.join(d, e.name); if (e.isDirectory()) { if (deep > 0 && !skip.test(e.name)) await walk(p, deep - 1); } else if (/\.gguf$/i.test(e.name) && !/mmproj|-0000[2-9]-of-|-000[1-9]\d-of-|^ggml-vocab/i.test(e.name)) { const st = await fs.promises.stat(p).catch(() => null); if (st && st.size > 5e7) out.set(p.toLowerCase(), { id: p, name: niceName(p), size: st.size, path: p }); } }
    };
    for (const p of this.s.aiFiles) { const st = await fs.promises.stat(p).catch(() => null); if (st) out.set(p.toLowerCase(), { id: p, name: niceName(p), size: st.size, path: p }); }
    if (this.testDirs) { for (const d of this.testDirs) await walk(d, 3); return [...out.values()]; }
    for (const [d, n] of [[this.models, 2], [home('.lmstudio/models'), 4], [home('.cache/lm-studio/models'), 4], [home('.cache/huggingface/hub'), 6], [path.join(env('APPDATA'), 'Jan/data'), 6], [path.join(env('LOCALAPPDATA'), 'nomic.ai/GPT4All'), 2], [home('Downloads'), 2], [home('Documents'), 2], [home('Desktop'), 1]]) await walk(d, n);
    if (whole) { this.scanStop = false; for (const l of 'CDEFGHIJ') if (fs.existsSync(l + ':\\')) await walk(l + ':\\', 9); }
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  // Starts an AI app that is installed but not running, without opening its window.
  // Typing and sending may both ask for it: only one is ever started, or the first would be lost and stay behind.
  start(id) { this.starting = this.starting || new Map(); if (!this.starting.has(id)) this.starting.set(id, this.startNow(id).finally(() => this.starting.delete(id))); return this.starting.get(id); }
  async startNow(id) {
    if (id === 'ollama') { const exe = this.ollamaExe(); if (!exe) throw new Error('Ollama isn’t installed.'); if (!this.ollama || this.ollama.exitCode !== null || this.ollama.signalCode) { this.ollama = spawn(exe, ['serve'], { windowsHide: true, stdio: 'ignore' }); this.ollama.on('error', () => {}); } }
    else { const exe = this.lmsExe(); if (!exe) throw new Error('Start that app yourself, then search again.'); await run(exe, ['server', 'start'], 60000); }
    for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 500)); const s = (await this.scan()).find((x) => x.id === id); if (s?.on) return this.found; }
    throw new Error('It didn’t start. Open the app yourself, then search again.');
  }
  // ---- downloads, checked against a fingerprint ----
  async fetchFile(id, name, url, to, size, sha) {
    if (this.jobs.get(id)?.view.state === 'loading') return this.jobs.get(id).done;
    const stop = new AbortController(), view = { state: 'loading', name, got: 0, size, speed: 0 }, job = { view, stop }; this.jobs.set(id, job); const tell = () => this.ctx.broadcast('ai-jobs', { id, ...view }, 'ai');
    view.starting = true; tell(); // the page shows it right away, before the server has answered
    job.done = (async () => {
      const part = to + '.part'; await fs.promises.mkdir(path.dirname(to), { recursive: true }); let have = (await fs.promises.stat(part).catch(() => null))?.size || 0; if (have > size) { await fs.promises.rm(part); have = 0; }
      const room = await fs.promises.statfs(path.dirname(to)); if (room.bavail * room.bsize < size - have + 0.5 * GB) throw new Error(`There isn’t enough room on ${path.parse(to).root.slice(0, 2)}. Choose another folder for models first.`);
      const hash = crypto.createHash('sha256'); if (have) for await (const d of fs.createReadStream(part)) hash.update(d); view.got = have;
      if (have < size) {
        const r = await fetch(url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: stop.signal }); if (!r.ok) throw new Error('The download server answered ' + r.status + '.'); if (have && r.status !== 206) throw new Error('The download couldn’t continue. Delete it and start again.');
        const f = await fs.promises.open(part, have ? 'a' : 'w'); let last = 0, was = have; view.starting = false;
        try { for await (const d of r.body) { await f.write(d); hash.update(d); view.got += d.length; if (view.got > size) throw new Error('The file is bigger than it should be.'); const now = Date.now(); if (now - last > 400) { if (last) view.speed = ((view.got - was) / (now - last)) * 1000; was = view.got; last = now; tell(); } } } finally { await f.close(); }
      }
      view.state = 'checking'; view.starting = false; tell(); if (view.got !== size || hash.digest('hex') !== sha) { await fs.promises.rm(part, { force: true }); throw new Error('The file arrived damaged, so it was deleted. Try again.'); }
      await fs.promises.rename(part, to); view.state = 'done'; tell(); return to;
    })().catch((e) => { view.starting = false; view.state = stop.signal.aborted ? 'paused' : 'failed'; view.error = stop.signal.aborted ? '' : e.message; tell(); if (!stop.signal.aborted) throw e; });
    return job.done;
  }
  async download(id) {
    const m = MODELS.find((x) => x.id === id); if (!m) throw new Error('Unknown model.'); const to = path.join(this.models, path.basename(m.url)); if (fs.existsSync(to)) return to;
    const got = await this.fetchFile(id, m.name, m.url, to, m.size, m.sha); if (got) { await this.engine(); await this.scan(); } return got;
  }
  stopDownload(id) { this.jobs.get(id)?.stop.abort(); }
  async dropDownload(id) { this.stopDownload(id); const m = MODELS.find((x) => x.id === id); if (!m) return; await this.jobs.get(id)?.done.catch(() => {}); this.jobs.delete(id); await fs.promises.rm(path.join(this.models, path.basename(m.url)) + '.part', { force: true }); }
  // What was downloaded here, and removing it again.
  async downloaded() {
    const { weigh } = require('./engines'), l = []; for (const m of MODELS) { const s = await fs.promises.stat(path.join(this.models, path.basename(m.url))).catch(() => null); if (s) l.push({ id: m.id, name: m.name, say: 'AI model', size: s.size }); }
    const e = path.dirname(this.exe); if (!this.engineExe && fs.existsSync(e)) l.push({ id: 'engine', name: 'AI engine', say: 'Runs AI models. It comes back by itself when you use a model', size: await weigh(e) }); return l;
  }
  async remove(id) {
    const { wipe } = require('./engines'); if (this.jobs.get(id) && ['loading', 'checking'].includes(this.jobs.get(id).view?.state)) throw new Error('It is still downloading.');
    if (id === 'engine') { this.unload(); if (!this.engineExe) await wipe(path.dirname(this.exe)); return; }
    const m = MODELS.find((x) => x.id === id); if (!m) throw new Error('Unknown model.'); const file = path.join(this.models, path.basename(m.url)); if (this.server?.file === file || this.loading) this.unload(); await wipe(file); this.jobs.delete(id);
    const a = this.s.aiModel; if (a?.source === 'file' && path.resolve(a.model) === path.resolve(file)) this.ctx.set('aiModel', null); await this.scan();
  }
  async engine() {
    if (fs.existsSync(this.exe)) return this.exe; const zip = path.join(this.dir, 'engine.zip'), to = path.dirname(this.exe);
    if (!(await this.fetchFile('engine', 'AI engine', ENGINE.url, zip, ENGINE.size, ENGINE.sha))) throw new Error('The engine download was stopped.');
    await untar(zip, to + '.new'); await fs.promises.rm(to, { recursive: true, force: true }); await fs.promises.rename(to + '.new', to); await fs.promises.rm(zip, { force: true });
    if (!fs.existsSync(this.exe)) throw new Error('The engine is missing a file. Try again.'); return this.exe;
  }
  // Loads a model file. The engine measures the free graphics memory and puts as much there as fits.
  load(file, tell) { const k = file + this.noGpu; if (this.loading?.k === k) return this.loading.p; const l = this.loading = { k, p: this.loadNow(file, tell).finally(() => { if (this.loading === l) this.loading = null; }) }; return l.p; }
  async loadNow(file, tell = () => {}) {
    const want = JSON.stringify([file, this.s.aiContext, this.s.aiGpu && !this.noGpu]); if (this.server?.want === want && this.server.proc.exitCode === null) { await this.server.ready; return this.server; }
    if (!fs.existsSync(file)) throw new Error('That model file is gone.'); const head = Buffer.alloc(4), f = await fs.promises.open(file); await f.read(head, 0, 4, 0); await f.close(); if (head.toString() !== 'GGUF') throw new Error('That isn’t a GGUF model file.');
    const exe = await this.engine(), hw = await this.hardware(), v = hw.gpu?.memory || 0; this.unload(); tell('Loading ' + niceName(file)); const port = await freePort(), key = crypto.randomBytes(24).toString('hex');
    const args = ['-m', file, '--host', '127.0.0.1', '--port', String(port), '-c', String(this.s.aiContext), '--parallel', '1', '-fitt', '300', '--no-webui', ...(this.s.aiGpu && !this.noGpu ? ['-ub', v < 3.5 * GB ? '32' : v < 7 * GB ? '128' : '512'] : ['-ngl', '0', '--device', 'none'])] /* small cards get small pieces: big ones take so long that Windows resets the driver */;
    const proc = spawn(exe, args, { windowsHide: true, cwd: path.dirname(exe), stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, LLAMA_API_KEY: key } }), sv = { want, file, proc, url: 'http://127.0.0.1:' + port, key, log: '' }; this.server = sv;
    proc.stderr.on('data', (d) => { sv.log = (sv.log + d).slice(-60000); }); proc.on('error', (e) => { sv.log += e.message; });
    sv.ready = (async () => { const end = Date.now() + 300000; while (Date.now() < end) { if (proc.exitCode !== null || proc.killed) throw new Error(/out of memory|failed to allocate|ErrorOutOfDeviceMemory/i.test(sv.log) ? 'There isn’t enough free memory for this model. Close some programs, or choose a smaller one.' : 'This model couldn’t be started. It may be damaged, or too new for the engine.'); try { if ((await fetch(sv.url + '/health', { signal: AbortSignal.timeout(2000) })).ok) return; } catch {} await new Promise((r) => setTimeout(r, 300)); } throw new Error('The model took too long to load.'); })();
    try { await sv.ready; } catch (e) { if (this.server === sv) this.unload(); throw e; }
    const g = /offloaded (\d+)\/(\d+) layers/.exec(sv.log); sv.gpu = g ? { on: +g[1], of: +g[2] } : null; return sv;
  }
  unload() { const p = this.server?.proc; this.server = null; if (p && p.exitCode === null) p.kill(); }
  stop() { this.scanStop = true; for (const j of this.jobs.values()) j.stop.abort(); this.unload(); if (this.ollama && this.ollama.exitCode === null) { try { require('child_process').spawnSync(sys('taskkill.exe'), ['/pid', String(this.ollama.pid), '/t', '/f'], { windowsHide: true, timeout: 4000 }); } catch {} } } // waits, or Ollama's own engine would stay behind and keep the memory
  // ---- talking to a model ----
  // pick: { source, model }. Returns { text, calls } and streams through on(kind, piece).
  async chat(pick, messages, tools, { signal, on = () => {}, think = false, limit = 0 } = {}) {
    if (!pick?.model) throw new Error('Choose an AI model first.');
    if (pick.source === 'file') {
      const go = async () => { const sv = await this.load(pick.model, (t) => on('state', t)); clearTimeout(this.rest); try { return await this.withTools(pick, messages, tools, (m, t) => this.openai(sv.url, 'local', m, t, { signal, on, key: sv.key, think, limit, own: true, told: tools })); } finally { this.rest = setTimeout(() => this.unload(), 20 * 60000); this.rest.unref?.(); } };
      try { return await go(); } catch (e) {
        // The graphics driver gave up. Go on with the processor: slower, but it works.
        const sv = this.server; await new Promise((r) => setTimeout(r, 300)); if (signal?.aborted || this.noGpu || !this.s.aiGpu || !sv || (sv.proc.exitCode === null && !/device lost|DeviceLost/i.test(sv.log))) throw e; this.noGpu = true; this.unload(); on('state', 'The graphics card stopped answering, so the processor takes over'); return go();
      }
    }
    if (pick.source.startsWith('cloud:')) { const id = pick.source.slice(6), k = this.keys[id]; if (!k) throw new Error('The key for this service is gone. Choose another AI model.'); return this.withTools(pick, messages, tools, (m, t) => this.openai(k.url, pick.model, m, t, { signal, on, think, limit, told: tools, cloud: { id, ...k } })); }
    let src = (this.found || (await this.scan())).find((x) => x.id === pick.source); if (!src?.on) { await this.scan(); src = this.found.find((x) => x.id === pick.source); if (src?.start && !src.on) { on('state', 'Starting ' + src.name); await this.start(src.id); src = this.found.find((x) => x.id === pick.source); } } if (!src?.on) throw new Error('That AI app isn’t running.');
    return this.withTools(pick, messages, tools, (m, t) => (src.kind === 'ollama' ? this.native(src.url, pick.model, m, t, { signal, on, think, limit, told: tools }) : this.openai(src.url, pick.model, m, t, { signal, on, think, limit, told: tools })));
  }
  // Models that weren't made for tools get them explained in words instead.
  async withTools(pick, messages, tools, go) {
    const key = pick.source + pick.model; if (!tools?.length) return go(messages);
    if (!this.noTools.has(key)) try { return await go(messages, tools); } catch (e) { if (!/tool|jinja|template/i.test(e.message) || e.name === 'AbortError') throw e; this.noTools.add(key); }
    const how = `\n\nYou have tools. To use one, answer with only this, on its own line:\n<tool_call>{"name":"tool_name","arguments":{}}</tool_call>\nThen wait for the result. The tools:\n` + tools.map(({ function: f }) => `${f.name}(${Object.entries(f.parameters.properties).map(([k, v]) => `${k}: ${v.type}`).join(', ')}) - ${f.description}`).join('\n');
    const plain = messages.map((m) => (m.role === 'system' ? { ...m, content: m.content + how } : m.role === 'tool' ? { role: 'user', content: `Result of ${m.name}:\n${m.content}` } : m.tool_calls ? { role: 'assistant', content: (m.content || '') + m.tool_calls.map((c) => `\n<tool_call>{"name":"${c.function.name}","arguments":${c.function.arguments}}</tool_call>`).join('') } : m));
    if (plain[0]?.role !== 'system') plain.unshift({ role: 'system', content: how.trim() }); return go(plain);
  }
  async post(url, body, signal, key, cloud) {
    const o = { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', ...(cloud ? this.heads(cloud.id, cloud.key) : key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body), signal }, r = await (cloud ? this.cloudFetch(url, o) : fetch(url, o)).catch((e) => { if (signal?.aborted) throw e; throw new Error(cloud ? `${cloud.name} didn’t answer. Are you online?` : 'The AI model stopped answering.'); });
    if (cloud && (r.status === 401 || r.status === 403)) throw new Error(`${cloud.name} doesn’t accept your key any more. Add it again under “Choose a model”.`); if (cloud && r.status === 429) throw new Error(`You reached the limit of your ${cloud.name} account. Wait a little, or choose another model.`);
    if (!r.ok) { const t = await r.text(); let m = t; try { const j = JSON.parse(t); m = j.error?.message || j.error || t; } catch {} m = String(m).slice(0, 300); throw new Error(/context|exceed.*(size|length)/i.test(m) ? 'This chat got too long for the model. Start a new chat, or choose a longer memory in the AI settings.' : m || 'The AI model answered ' + r.status); } return r;
  }
  async native(url, model, messages, tools, { signal, on, think, limit, told }) {
    if (!this.can.has(model)) this.can.set(model, (await this.get(url + '/api/show', 8000, { method: 'POST', body: JSON.stringify({ model }) }).catch(() => ({}))).capabilities || []); const can = this.can.get(model);
    if (tools && can.length && !can.includes('tools')) throw new Error('no tool support');
    const msgs = messages.map((m) => ({ role: m.role, content: m.content || '', ...(m.name ? { tool_name: m.name } : {}), ...(m.tool_calls ? { tool_calls: m.tool_calls.map((c) => ({ function: { name: c.function.name, arguments: safe(c.function.arguments) } })) } : {}) }));
    // Ollama is careful and may leave most of a model off the graphics card. When all of it fits, ask for all of it: about twice as fast.
    const size = this.found?.find((x) => x.id === 'ollama')?.models.find((m) => m.id === model)?.size || 0, card = (await this.hardware().catch(() => null))?.gpu?.memory || 0, all = this.s.aiGpu && size && size + 4.5e8 < card && !this.tight?.has(model);
    const ask = (all) => this.post(url + '/api/chat', { model, messages: msgs, ...(tools ? { tools } : {}), ...(can.includes('thinking') ? { think } : {}), stream: true, keep_alive: '10m', options: { num_ctx: this.s.aiContext, ...(limit ? { num_predict: limit } : {}), temperature: tiny(model) && tools?.length ? Math.min(this.s.aiTemp, 0.2) : this.s.aiTemp, ...(!this.s.aiGpu ? { num_gpu: 0 } : all ? { num_gpu: 99 } : {}) } }, signal);
    const r = await ask(all).catch((e) => { if (!all || signal?.aborted || /too long for the model/.test(e.message)) throw e; (this.tight = this.tight || new Set()).add(model); return ask(false); });
    const out = reader(on, tools || told), calls = []; await lines(r.body, (l) => { const j = JSON.parse(l); if (j.error) throw new Error(j.error); const m = j.message || {}; if (m.thinking) on('think', m.thinking); const full = m.content && out.push(m.content); for (const c of m.tool_calls || []) calls.push({ name: c.function.name, args: c.function.arguments || {} }); if (full) return true; if (j.done && j.eval_count) on('speed', j.eval_count / (j.eval_duration / 1e9)); });
    return out.end(calls);
  }
  async openai(url, model, messages, tools, { signal, on, key, think, own, limit, told, cloud }) {
    const body = { model, messages, ...(tools ? { tools } : {}), stream: true, ...(limit ? { max_tokens: limit } : {}), temperature: this.s.aiTemp, ...(own ? { chat_template_kwargs: { enable_thinking: think }, cache_prompt: true } : {}) }, send = () => this.post(url + (cloud ? '' : '/v1') + '/chat/completions', body, signal, key, cloud);
    // Some online models refuse these two settings.
    const r = await send().catch((e) => { if (!cloud || !/temperature|max_tokens/i.test(e.message)) throw e; delete body.temperature; delete body.max_tokens; return send(); });
    const out = reader(on, tools || told), part = []; await lines(r.body, (l) => {
      if (!l.startsWith('data:')) return; l = l.slice(5).trim(); if (l === '[DONE]') return; const j = JSON.parse(l); if (j.error) throw new Error(j.error.message || String(j.error)); if (j.timings?.predicted_per_second) on('speed', j.timings.predicted_per_second); const d = j.choices?.[0]?.delta; if (!d) return;
      if (d.reasoning_content || d.reasoning) on('think', d.reasoning_content || d.reasoning); const full = d.content && out.push(d.content); for (const c of d.tool_calls || []) { const p = (part[c.index || 0] = part[c.index || 0] || { name: '', args: '' }); if (c.function?.name) p.name += c.function.name; if (c.function?.arguments) p.args += c.function.arguments; } if (full) return true;
    }); return out.end(part.filter(Boolean).map((c) => ({ name: c.name, args: safe(c.args), bad: !valid(c.args) })));
  }
}
const valid = (s) => { try { JSON.parse(s || '{}'); return true; } catch { return false; } };
const safe = (s) => { if (s && typeof s === 'object') return s; try { const v = JSON.parse(s || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
async function lines(body, fn) { const d = new TextDecoder(); let rest = ''; for await (const c of body) { rest += d.decode(c, { stream: true }); let i; while ((i = rest.indexOf('\n')) >= 0) { const l = rest.slice(0, i).trim(); rest = rest.slice(i + 1); if (l && fn(l) === true) return; } } if (rest.trim()) fn(rest.trim()); }
// Finds the action in an object a model wrote as plain text. Models write these in many ways.
function asCall(v, known) {
  if (Array.isArray(v)) v = v[0]; if (!v || typeof v !== 'object') return null; const f = v.function && typeof v.function === 'object' ? v.function : v, name = f.name || f.tool || f.tool_name || f.action || (typeof v.function === 'string' ? v.function : null), args = f.arguments ?? f.parameters ?? f.args ?? f.input;
  if (typeof name !== 'string' || !(known.has(name) || (v.type === 'function' && args !== undefined))) return null; return { name, args: safe(args) };
}
// An action with broken quotes or brackets: takes the tool and the pieces that can still be read. The tool checks what is missing.
function mend(s, tools) {
  const names = tools.map((t) => t.function.name), name = (s.match(/\w+/g) || []).find((x) => names.includes(x)); if (!name) return null; const p = tools.find((t) => t.function.name === name).function.parameters?.properties || {}, args = {};
  for (const k of Object.keys(p)) { const m = new RegExp(`["'\\s]${k}["'\\s]*:\\s*(\\[[^\\]]*\\]|["'\\s]*[^"{}]+)`).exec(s); if (m) args[k] = m[1].replace(/^["'\s]+|["'\s,]+$/g, ''); } return { name, args };
}
// Where an object that starts here ends, or -1 when it isn't finished.
function closes(s, at) { let deep = 0, str = false; for (let i = at; i < s.length; i++) { const c = s[i]; if (str) { if (c === '\\') i++; else if (c === '"') str = false; } else if (c === '"') str = true; else if (c === '{' || c === '[') deep++; else if ((c === '}' || c === ']') && !--deep) return i + 1; } return -1; }
const KEYS = 'type|name|function|tool|tool_name|action|arguments|parameters', HEAD = new RegExp(`^\\{\\s*"(${KEYS})"\\s*:`), HALF = /^\{\s*("(\w{0,10}("\s*)?)?)?$/;
// Splits what a model writes into words for you, private thinking, and actions written as text.
function reader(on, tools) {
  const known = new Set((tools || []).map((t) => t.function.name)); let all = '', at = 0, mode = 'text', wait = '', full = false; const TAGS = ['<think>', '</think>', '<tool_call>', '</tool_call>'], raw = [], found = []; let text = '';
  const say = (s) => { if (s) { text += s; on('text', s); } };
  // Holds back anything that may turn out to be an action, and stops at the first one: the next step has to wait for its result.
  const words = (s, end) => {
    if (full) return; wait += s; if (!known.size) { say(wait); wait = ''; return; }
    for (let from = 0; ;) {
      const p = wait.indexOf('{', from); if (p < 0) break; const o = wait.slice(p); if (!HEAD.test(o)) { if (HALF.test(o) && !end) { const f = wait.slice(0, p).match(/\n?\s*(```\w*\s*|<\|\w*\|>\s*|\[\s*)?$/); say(wait.slice(0, p - f[0].length)); wait = f[0] + o; return; } from = p + 1; continue; }
      const lead = wait.slice(0, p).match(/\n?\s*(```\w*\s*|<\|\w*\|>\s*|\[\s*)?$/)[0], stop = closes(wait, p); let v = null;
      if (stop < 0 && !end) { say(wait.slice(0, p - lead.length)); wait = lead + o; on('state', 'Choosing the next step'); return; }
      const body = stop < 0 ? o.trim() : wait.slice(p, stop); for (const tail of stop < 0 ? ['', '}', '}}', '}}}', '"}', '"}}', '"}}}'] : ['']) try { v = asCall(JSON.parse(body + tail), known); if (v) break; } catch {}
      if (!v && /^\{\s*"(type"\s*:\s*"function|function"|tool)|"(arguments|parameters)"/.test(body)) v = mend(body, tools); if (v) { say(wait.slice(0, p - lead.length)); found.push(v); wait = ''; full = true; return; } if (stop < 0) break; from = stop;
    }
    // The end of the text may still become a code block or a mark that belongs to an action.
    const f = end ? null : wait.match(/(\n\s*`{1,3}\w*\s*|^\s*`{1,3}\w*\s*|<\|?\w*\|?>?\s*)$/), keep = f && f[0].length < 24 ? f[0].length : 0; say(wait.slice(0, wait.length - keep)); wait = keep ? wait.slice(-keep) : '';
  };
  const give = (s) => { if (!s) return; if (mode === 'text') words(s); else if (mode === 'think') on('think', s); else raw[raw.length - 1] += s; };
  const step = (end) => { for (;;) { let i = -1, tag; for (const t of TAGS) { const p = all.indexOf(t, at); if (p >= 0 && (i < 0 || p < i)) { i = p; tag = t; } } if (i < 0) break; give(all.slice(at, i)); at = i + tag.length; if (tag === '<think>') mode = 'think'; else if (tag === '<tool_call>') { mode = 'call'; raw.push(''); } else mode = 'text'; }
    // Keep back a piece that could be the start of a tag.
    let keep = all.length; if (!end) for (let n = Math.min(12, all.length - at); n > 0; n--) if (TAGS.some((t) => t.startsWith(all.slice(-n)))) { keep = all.length - n; break; } if (keep > at) { give(all.slice(at, keep)); at = keep; } };
  // push answers true when the model should stop writing.
  return { push: (s) => { all += s; step(); return full; }, end: (calls) => { step(true); words('', true); for (const r of raw) { const j = safe(r.trim()), v = asCall(j, known) || (j.name && { name: String(j.name), args: safe(j.arguments || j.parameters) }); if (v) calls.push(v); } if (!calls.length) calls.push(...found); if (found.length) text = text.replace(/[\s[{`]+$/, ''); return { text: text.replace(/^[\s}\]]+(?=\n|$)/, '').trim(), calls }; } };
}
// A model with fewer than 2 billion parameters: it answers simple questions, but gets lost in long tasks.
const tiny = (name) => { const m = /(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)\s?(b|m)(?![a-z0-9])/i.exec(String(name || '').split(/[\\/]/).pop()); return !!m && (m[2].toLowerCase() === 'm' || +m[1] < 2); };
module.exports = { Llm, CLOUD, MODELS, ENGINE, nearby, reader, tiny };
