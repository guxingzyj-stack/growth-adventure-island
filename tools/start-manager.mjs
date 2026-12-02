import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.KB_MANAGEMENT_PORT || 8790), url = 'http://127.0.0.1:' + port;
const folder = process.env.KB_MANAGEMENT_DIR || path.join(root, '.local/management');
fs.mkdirSync(folder, { recursive: true });
async function alive() {
  try { const r = await fetch(url + '/api/local/config', { headers: { 'X-KB-Local': '1' }, signal: AbortSignal.timeout(2000) }); return r.ok; }
  catch { return false; }
}
if (!await alive()) {
  const log = fs.openSync(path.join(folder, 'service.log'), 'a');
  const child = spawn(process.execPath, [path.join(root, 'tools/manage.mjs')], {
    cwd: root, env: process.env, detached: true, windowsHide: true, stdio: ['ignore', log, log]
  });
  child.unref(); fs.closeSync(log);
  fs.writeFileSync(path.join(folder, 'service.json'), JSON.stringify({ pid: child.pid, port, startedAt: Date.now() }));
  const deadline = Date.now() + 20000;
  while (!await alive() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 500));
  if (!await alive()) throw new Error('电脑工作台未能启动，请查看本机 .local/management/service.log');
}
if (!process.argv.includes('--no-open') && process.platform === 'win32') {
  const browser = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Start-Process '" + url + "/studio.html'"],
    { detached: true, stdio: 'ignore', windowsHide: true }); browser.unref();
}
console.log('电脑工作台已就绪：' + url + '/studio.html');
