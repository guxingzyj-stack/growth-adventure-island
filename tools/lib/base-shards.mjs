import fs from 'node:fs';

export function baseShards(directory) {
  return fs.readdirSync(directory).filter(name => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(name)).sort();
}
