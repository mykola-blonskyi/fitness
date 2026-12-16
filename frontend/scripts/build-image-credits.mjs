#!/usr/bin/env node
// Rebuilds src/features/legal/image-credits.json from
// reports/summaries/catalog-image-sources.csv. Run after replacing catalog images.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const HEADERS = { 'User-Agent': 'catalog-image-credits/1.0' };

async function getJson(url, init) {
  const res = await fetch(url, { ...init, headers: HEADERS });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const text = (html) =>
  (html ?? '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim();

const csv = readFileSync(
  new URL('reports/summaries/catalog-image-sources.csv', root),
  'utf-8',
);
const titles = [
  ...new Set(
    [...csv.matchAll(/https:\/\/\w+\.wikimedia\.org\/\S+/g)].map(([url]) => {
      const parts = url.split('/');
      const name = url.includes('/thumb/') ? parts.at(-2) : parts.at(-1);
      return `File:${decodeURIComponent(name).replaceAll('_', ' ')}`;
    }),
  ),
].sort((a, b) => a.localeCompare(b, 'en'));

// This file's author field holds a notice instead of the name.
const AUTHORS = { 'File:Lamb meat (1).jpg': 'Pavel Ševela' };

const wikimedia = [];
for (let i = 0; i < titles.length; i += 50) {
  const { query } = await getJson('https://commons.wikimedia.org/w/api.php', {
    method: 'POST',
    body: new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      prop: 'imageinfo',
      iiprop: 'extmetadata|url',
      iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
      titles: titles.slice(i, i + 50).join('|'),
    }),
  });
  for (const page of query.pages) {
    const info = page.imageinfo?.[0];
    const license = text(info?.extmetadata.LicenseShortName?.value);
    if (!license) throw new Error(`No licence for ${page.title}`);
    wikimedia.push({
      title: page.title.replace(/^File:/, '').replace(/\.\w+$/, ''),
      url: info.descriptionurl,
      author: AUTHORS[page.title] ?? text(info.extmetadata.Artist?.value),
      license,
      licenseUrl: info.extmetadata.LicenseUrl?.value ?? null,
    });
  }
}
wikimedia.sort((a, b) => a.title.localeCompare(b.title, 'en'));

const { results: licenses } = await getJson(
  'https://wger.de/api/v2/license/?format=json',
);
const { results: images } = await getJson(
  'https://wger.de/api/v2/exerciseimage/?format=json&limit=2000',
);
const wger = new Map();
for (const image of images) {
  const { short_name, url } = licenses.find((l) => l.id === image.license);
  const author = image.license_author.trim();
  wger.set(`${author}|${short_name}`, {
    author,
    license: short_name,
    licenseUrl: url,
  });
}

writeFileSync(
  new URL('frontend/src/features/legal/image-credits.json', root),
  JSON.stringify(
    {
      wikimedia,
      wger: [...wger.values()].sort((a, b) =>
        a.author.localeCompare(b.author, 'en'),
      ),
    },
    null,
    2,
  ) + '\n',
);
console.log(`${wikimedia.length} Wikimedia files, ${wger.size} wger credits`);
