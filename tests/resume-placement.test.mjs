import test from 'node:test';
import assert from 'node:assert/strict';
import { placeProject } from '../lib/resume-placement.mjs';

test('dropping a library project inserts it at the chosen position', () => {
  assert.deepEqual(placeProject(['Web', 'ML'], 'Shell', 'ML'), ['Web', 'Shell', 'ML']);
  assert.deepEqual(placeProject(['Web'], 'Shell'), ['Web', 'Shell']);
});

test('moving a placed project preserves order without duplicates', () => {
  assert.deepEqual(placeProject(['Web', 'ML', 'Shell'], 'Shell', 'Web'), ['Shell', 'Web', 'ML']);
  assert.deepEqual(placeProject(['Web', 'ML'], 'Web'), ['ML', 'Web']);
  assert.deepEqual(placeProject(['Web', 'ML'], 'Web', 'Web'), ['Web', 'ML']);
});

test('a full resume accepts moves and rejects extra projects', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F'];
  assert.deepEqual(placeProject(names, 'G'), names);
  assert.deepEqual(placeProject(names, 'F', 'A'), ['F', 'A', 'B', 'C', 'D', 'E']);
  assert.deepEqual(names, ['A', 'B', 'C', 'D', 'E', 'F']);
});
