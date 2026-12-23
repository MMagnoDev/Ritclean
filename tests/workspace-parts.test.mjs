import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deserializeWorkspaceParts,
  diffWorkspaceParts,
  serializeWorkspaceParts,
} from '../lib/workspace-parts.ts';
import { assertSafeWorkspaceWrite, hourlyArchiveId } from '../lib/workspace-safety.ts';

function sampleWorkspace() {
  return {
    people: [{ id: 'rafael', name: 'Rafael', role: 'Gestão', color: '#fff', capacity: 40 }],
    projects: Array.from({ length: 125 }, (_, i) => ({
      id: `p-${i}`,
      name: `Cliente ${i}`,
      agency: 'Clean',
      description: '',
      color: '#eee',
      stages: [0],
      createdAt: '2026-12-01T00:00:00.000Z',
    })),
    activities: Array.from({ length: 62 }, (_, i) => ({
      id: `a-${i}`,
      projectId: `p-${i}`,
      stage: 0,
      ownerId: 'rafael',
      status: 'todo',
      estimate: 60,
      due: '2026-12-10',
      scheduled: '2026-12-09',
      priority: 'normal',
      decisions: [],
      logs: [],
      timer: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    })),
    events: Array.from({ length: 260 }, (_, i) => ({
      id: `e-${i}`,
      activityId: `a-${i % 62}`,
      at: '2026-12-01T00:00:00.000Z',
      text: `Evento ${i}`,
    })),
    movements: [],
    workDays: Array.from({ length: 6 }, (_, i) => ({
      id: `d-${i}`,
      date: `2026-12-0${i + 1}`,
      ownerId: 'rafael',
      startedAt: '2026-12-01T12:00:00.000Z',
      segments: [],
    })),
    planChanges: Object.fromEntries(
      Array.from({ length: 45 }, (_, i) => [`key-${String(i).padStart(3, '0')}`, [{ at: '2026-12-01' }]]),
    ),
    settings: { estimates: [60], owners: ['rafael'] },
    demo: false,
  };
}

function mapToRows(parts, version) {
  const rows = [{ part_key: '__version__', data: version }];
  for (const [part_key, raw] of parts.entries()) {
    rows.push({ part_key, data: JSON.parse(raw) });
  }
  return rows;
}

test('round-trips workspace parts with exact order and optional fields', () => {
  const ws = sampleWorkspace();
  const parts = serializeWorkspaceParts(ws);
  const assembled = deserializeWorkspaceParts(mapToRows(parts, 42));
  assert.equal(assembled.version, 42);
  assert.deepStrictEqual(assembled.workspace, ws);
});

test('preserves absent optional sharded keys and empty arrays', () => {
  const ws = {
    people: [],
    projects: [],
    activities: [],
    events: [],
    settings: { estimates: [60], owners: [] },
    demo: false,
  };
  const parts = serializeWorkspaceParts(ws);
  const assembled = deserializeWorkspaceParts(mapToRows(parts, 7));
  assert.equal(assembled.version, 7);
  assert.deepStrictEqual(assembled.workspace, ws);
  assert.equal('movements' in assembled.workspace, false);
  assert.equal('workDays' in assembled.workspace, false);
  assert.equal('planChanges' in assembled.workspace, false);
});

test('returns null when version or meta row is missing', () => {
  assert.deepStrictEqual(deserializeWorkspaceParts([]), { version: null, workspace: null });
  assert.deepStrictEqual(deserializeWorkspaceParts([{ part_key: '__version__', data: 1 }]), {
    version: null,
    workspace: null,
  });
  assert.deepStrictEqual(deserializeWorkspaceParts([{ part_key: 'meta', data: {} }]), {
    version: null,
    workspace: null,
  });
});

test('produces minimal diff on single edit, append, and shrink/delete', () => {
  const ws = sampleWorkspace();
  const base = serializeWorkspaceParts(ws);

  // Full bootstrap when previous is null
  const bootstrap = diffWorkspaceParts(null, base);
  assert.equal(bootstrap.replaceAll, true);
  assert.deepStrictEqual(bootstrap.deleteKeys, []);
  assert.equal(Object.keys(bootstrap.parts).length, base.size);

  // Single activity edit -> only 1 chunk changed
  const edited = structuredClone(ws);
  edited.activities[55].status = 'doing';
  const nextEdited = serializeWorkspaceParts(edited);
  const editDiff = diffWorkspaceParts(base, nextEdited);
  assert.equal(editDiff.replaceAll, false);
  assert.deepStrictEqual(Object.keys(editDiff.parts), ['activities:1']);
  assert.deepStrictEqual(editDiff.deleteKeys, []);

  // Append event -> only tail chunk changed
  const appended = structuredClone(edited);
  appended.events.push({
    id: 'e-new',
    activityId: 'a-0',
    at: '2026-12-02T00:00:00.000Z',
    text: 'Novo',
  });
  const nextAppended = serializeWorkspaceParts(appended);
  const appendDiff = diffWorkspaceParts(nextEdited, nextAppended);
  assert.equal(appendDiff.replaceAll, false);
  assert.deepStrictEqual(Object.keys(appendDiff.parts), ['events:1']);
  assert.deepStrictEqual(appendDiff.deleteKeys, []);

  // Shrink projects below chunk boundary -> chunk deleted
  const shrunk = structuredClone(appended);
  shrunk.projects = shrunk.projects.slice(0, 100);
  const nextShrunk = serializeWorkspaceParts(shrunk);
  const shrinkDiff = diffWorkspaceParts(nextAppended, nextShrunk);
  assert.equal(shrinkDiff.replaceAll, false);
  assert.deepStrictEqual(Object.keys(shrinkDiff.parts), []);
  assert.deepStrictEqual(shrinkDiff.deleteKeys, ['projects:1']);
});

test('hourlyArchiveId formats UTC hour bucket deterministically', () => {
  assert.equal(hourlyArchiveId(new Date('2026-12-23T23:45:12.345Z')), 'hourly:2026-12-23T23');
  assert.equal(hourlyArchiveId(new Date('2026-01-05T04:00:00.000Z')), 'hourly:2026-01-05T04');
});

test('assertSafeWorkspaceWrite allows normal edits and blocks mass wipes', () => {
  const prev = {
    projects: Array.from({ length: 100 }, (_, i) => ({ id: `p-${i}` })),
    activities: Array.from({ length: 100 }, (_, i) => ({ id: `a-${i}` })),
  };

  // Normal small drop is allowed (within thresholds)
  assert.doesNotThrow(() =>
    assertSafeWorkspaceWrite(prev, {
      projects: prev.projects.slice(0, 80),
      activities: prev.activities.slice(0, 75),
    }),
  );

  // Project drop >20% is blocked
  assert.throws(
    () =>
      assertSafeWorkspaceWrite(prev, {
        projects: prev.projects.slice(0, 79),
        activities: prev.activities,
      }),
    /projetos/i,
  );

  // Active activity drop >25% (even if total count stays same via soft-deletes) is blocked
  assert.throws(
    () =>
      assertSafeWorkspaceWrite(prev, {
        projects: prev.projects,
        activities: prev.activities.map((a, i) => (i < 26 ? { ...a, deleted: { id: `d-${i}` } } : a)),
      }),
    /atividades ativas/i,
  );

  // Total activity drop >25% is blocked
  const prevWithDeleted = {
    projects: prev.projects,
    activities: [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `act-${i}` })),
      ...Array.from({ length: 90 }, (_, i) => ({ id: `del-${i}`, deleted: { id: `d-${i}` } })),
    ],
  };
  assert.throws(
    () =>
      assertSafeWorkspaceWrite(prevWithDeleted, {
        projects: prevWithDeleted.projects,
        activities: prevWithDeleted.activities.slice(0, 74),
      }),
    /total de atividades/i,
  );

  // Below guard minimums or missing previous snapshot is allowed
  assert.doesNotThrow(() => assertSafeWorkspaceWrite(null, { projects: [], activities: [] }));
  assert.doesNotThrow(() =>
    assertSafeWorkspaceWrite(
      { projects: [{ id: 'p-1' }], activities: [{ id: 'a-1' }] },
      { projects: [], activities: [] },
    ),
  );
});
