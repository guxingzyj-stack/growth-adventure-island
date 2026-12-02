import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { atomicJSON } from './bank-store.mjs';

/** Windows 当前用户保护的密钥存储；不写明文 .env，也不将密钥返回给页面。 */
export class LocalVault {
  constructor(file) { this.file = file; this.cache = null; }
  transform(operation, input) {
    if (process.platform !== 'win32') throw new Error('本机密钥保存仅支持 Windows；其他系统请使用 DEEPSEEK_API_KEY 环境变量。');
    const script = "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; " +
      "$payload=[Console]::In.ReadToEnd(); " + (operation === 'protect' ?
        "[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($payload),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))" :
        "[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($payload),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))");
    try { return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { input, encoding: 'utf8', timeout: 15000, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }).trim(); }
    catch { throw new Error('本机受保护密钥存储不可用，未保存密钥。'); }
  }
  get() {
    if (this.cache) return this.cache;
    if (!fs.existsSync(this.file)) return this.cache = {};
    try {
      const record = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.cache = JSON.parse(this.transform('unprotect', record.protected)); return this.cache;
    } catch { throw new Error('无法读取本机受保护配置，请使用原 Windows 用户打开工作台。'); }
  }
  update(patch) {
    const next = { ...this.get(), ...patch };
    const encrypted = this.transform('protect', JSON.stringify(next));
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    atomicJSON(this.file, { schema: 1, protected: encrypted }); this.cache = next;
  }
}
