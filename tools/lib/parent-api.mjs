import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const ParentDomain = require('../../js/parent-domain.js');
export function settingsSnapshot(cfg) {
  return { config: cfg, revision: crypto.createHash('sha256')
    .update(JSON.stringify(ParentDomain.editable(cfg))).digest('hex') };
}
export function applySettings(cfg, body) {
  if (body.expectedRevision !== settingsSnapshot(cfg).revision)
    throw Object.assign(new Error('设置已被其他设备修改，请读取最新配置后再保存。'), { status: 409 });
  const errors = ParentDomain.validate(body.config);
  if (errors.length) throw Object.assign(new Error(errors.join('\n')), { status: 400 });
  return ParentDomain.mergeConfig(cfg, body.config);
}
