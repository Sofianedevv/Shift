import { expect, it } from 'vitest';
import { byMostRecent, formatPeriod } from './period.js';

it.each([
  ['2021-08', null, 'août 2021 – aujourd’hui'],
  ['2017', '2019-02', '2017 – février 2019'],
  ['2019', '2019', '2019'],
  [null, '2014', '2014'],
  [null, null, 'en cours'],
])('écrit la période %s, %s', (startDate, endDate, expected) => {
  expect(formatPeriod({ startDate, endDate })).toBe(expected);
});

it('classe du plus récent au plus ancien, même sans début', () => {
  const periods = [
    { startDate: null, endDate: '2014' },
    { startDate: '2021-03', endDate: null },
    { startDate: '2017', endDate: '2019' },
  ];
  expect(periods.toSorted(byMostRecent).map(({ startDate }) => startDate)).toEqual([
    '2021-03',
    '2017',
    null,
  ]);
});
