'use strict';
// One encrypted file with everything: settings, bookmarks, history, passwords, sign-ins, notes and lists.
// scrypt turns the password into a key, AES-256-GCM encrypts and also notices any change to the file.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib'), { promisify } = require('util');
const scrypt = promisify(crypto.scrypt), gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const MAGIC = Buffer.from('B553BAK1'), N = 2 ** 17, OPT = { N, r: 8, p: 1, maxmem: 300 * 1024 * 1024 };
async function seal(data, password) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = await scrypt(password.normalize('NFKC'), salt, 32, OPT), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(MAGIC); const body = Buffer.concat([c.update(await gzip(Buffer.from(JSON.stringify(data)))), c.final()]); return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}
async function unseal(b, password) {
  if (b.length < 60 || !b.subarray(0, 8).equals(MAGIC)) throw new Error('That isn’t a Browser553 backup.');
  const key = await scrypt(password.normalize('NFKC'), b.subarray(8, 24), 32, OPT), d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(24, 36)); d.setAAD(MAGIC); d.setAuthTag(b.subarray(36, 52));
  let raw; try { raw = Buffer.concat([d.update(b.subarray(52)), d.final()]); } catch { throw new Error('Wrong password, or the file is damaged.'); }
  return JSON.parse(await gunzip(raw));
}
const FILES = ['bookmarks', 'permissions', 'neverSave', 'prices'];
async function collect(ctx) {
  const out = { made: Date.now(), settings: ctx.settings.data, planner: ctx.planner.store.data, passwords: ctx.vault.load().map(({ origin, username, password }) => ({ origin, username, password })), cookies: await ctx.session.cookies.get({}), history: ctx.history.q.recent.all('%', '%', 1e6, 0), docs: await ctx.docs.all() };
  for (const k of FILES) out[k] = ctx[k].data; return out;
}
async function restore(ctx, d, importer) {
  const n = {}; for (const k of FILES) if (d[k]) { ctx[k].data = d[k]; ctx[k].save(); }
  if (d.settings) { ctx.settings.data = { ...ctx.settings.data, ...d.settings, priceFrom: d.settings.priceFrom === 'il' ? 'IL' : d.settings.priceFrom || 'all', backupPass: ctx.settings.data.backupPass }; ctx.settings.save(); } if (d.planner) { ctx.planner.store.data = d.planner; ctx.planner.changed(); }
  for (const p of d.passwords || []) ctx.vault.put(p.origin, p.username, p.password); if (d.passwords?.length) ctx.vault.save(); n.passwords = d.passwords?.length || 0;
  ctx.history.merge(d.history || []); n.history = d.history?.length || 0; n.cookies = (await importer.setCookies(ctx.session, d.cookies || [])).ok; n.docs = await ctx.docs.putAll(d.docs || []); n.bookmarks = d.bookmarks?.length || 0; return n;
}
async function write(ctx, file, password) { const b = await seal(await collect(ctx), password); await fs.promises.writeFile(file + '.tmp', b); await fs.promises.rename(file + '.tmp', file); return { size: b.length, name: path.basename(file) }; }
module.exports = { seal, unseal, collect, restore, write };
