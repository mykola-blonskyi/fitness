import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import credits from '@features/legal/image-credits.json';

it('credits every Wikimedia file the catalog uses, each with a linkable licence', () => {
  const csv = readFileSync(
    join(process.cwd(), '../reports/summaries/catalog-image-sources.csv'),
    'utf-8',
  );
  const used = new Set(csv.match(/https:\/\/\w+\.wikimedia\.org\/\S+/g));

  expect(credits.wikimedia).toHaveLength(used.size);
  for (const credit of [...credits.wikimedia, ...credits.wger]) {
    if (/^(CC|GFDL)/.test(credit.license)) {
      expect(credit.licenseUrl, credit.license).toMatch(/^https?:\/\//);
    }
  }
});
