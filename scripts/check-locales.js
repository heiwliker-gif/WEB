const fs = require('node:fs');
const path = require('node:path');

const localeDir = path.join(__dirname, '..', 'public', 'locales');
const codes = ['ru', 'kk', 'en'];
const locales = Object.fromEntries(
  codes.map((code) => {
    const file = path.join(localeDir, `${code}.json`);
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return [code, parsed.translations || {}];
  })
);
const reference = new Set(Object.keys(locales.ru));
let failed = false;

for (const code of codes.slice(1)) {
  const keys = new Set(Object.keys(locales[code]));
  const missing = [...reference].filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !reference.has(key));
  if (missing.length || extra.length) {
    failed = true;
    console.error(`${code}: missing [${missing.join(', ')}], extra [${extra.join(', ')}]`);
  }
}

if (failed) process.exit(1);
console.log(`Переводы синхронизированы: ${reference.size} ключей в RU/KK/EN.`);
