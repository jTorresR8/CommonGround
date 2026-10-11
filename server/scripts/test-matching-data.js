const assert = require('node:assert/strict');
const {
  buildCatalog,
  loadMatchingProfiles,
} = require('../services/matching-data');
const { createMatcher } = require('../services/matching-v2');
async function main() {
  const interests = [
    { id: 1, slug: 'arts', name: 'Arts', kind: 'category' },
    { id: 2, slug: 'dance', name: 'Dance', kind: 'activity' },
    { id: 3, slug: 'ballet', name: 'Ballet', kind: 'activity' },
    { id: 4, slug: 'salsa', name: 'Salsa', kind: 'activity' },
    { id: 5, slug: 'drawing', name: 'Drawing', kind: 'activity' },
  ];
  const edges = [
    [1, 2],
    [2, 3],
    [2, 4],
    [1, 5],
  ].map(([parent_id, child_id]) => ({ parent_id, child_id }));
  const compare = createMatcher(buildCatalog(interests, edges));
  assert.equal(compare(['ballet'], ['salsa']).score, 70);
  assert.equal(compare(['dance'], ['ballet']).score, 70);
  assert.equal(compare(['ballet'], ['drawing']).score, 15);
  assert.equal(compare(['dance', 'drawing'], ['dance', 'drawing']).score, 100);
  assert.throws(() =>
    buildCatalog(interests, [{ parent_id: 99, child_id: 2 }]),
  );
  let calls = 0;
  const fakeDb = {
    execute: async (sql, params) => {
      calls++;
      assert.deepEqual(params, ['4', '6']);
      return calls === 1
        ? [[{ id: 4 }, { id: 6 }]]
        : [[{ profile_id: 4, slug: 'dance' }]];
    },
  };
  const loaded = await loadMatchingProfiles(fakeDb, ['4', '6', '4']);
  assert.equal(calls, 2);
  assert.deepEqual(loaded.get('4').selectedSlugs, ['dance']);
  assert.deepEqual(loaded.get('6').selectedSlugs, []);
  await assert.rejects(() => loadMatchingProfiles(fakeDb, ['1 OR 1=1']));
  assert.equal(calls, 2);
  console.log('Activity grouping and batch-loading checks passed.');
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
