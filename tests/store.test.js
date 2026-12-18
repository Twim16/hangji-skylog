'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Store = require('../js/core/store.js');

function fakePersistentStorage(initial) {
  const map = new Map(initial ? Object.entries(initial) : []);
  const storage = {
    persistent: true,
    writes: 0,
    failWrites: false,
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (storage.failWrites) throw new Error('quota exceeded');
      storage.writes += 1;
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map);
    }
  };
  return storage;
}

function validInput(overrides) {
  return {
    start: 1000,
    takeoff: 2000,
    landing: 3000,
    shutdown: 4000,
    ...overrides
  };
}

test('add, update, remove and clear keep the snapshot and notify subscribers', () => {
  const storage = fakePersistentStorage();
  let clock = 100000;
  let counter = 0;
  const store = Store.createStore({
    storage,
    now: () => clock,
    idFactory: () => `id-${++counter}`
  });
  const events = [];
  const unsubscribe = store.subscribe((event) => events.push(event.reason));

  assert.equal(store.getStatus().persistent, true);
  const first = store.add(validInput());
  assert.equal(first.id, 'id-1');
  assert.equal(first.createdAt, 100000);
  assert.equal(first.updatedAt, 100000);

  clock = 200000;
  const second = store.add(validInput({ start: 5000, takeoff: 6000, landing: 7000, shutdown: 8000 }));
  assert.equal(second.id, 'id-2');
  assert.equal(store.getRecords().length, 2);

  clock = 300000;
  const updated = store.update('id-1', { landing: 3500, shutdown: 4500 });
  assert.equal(updated.updatedAt, 300000);
  assert.equal(updated.createdAt, 100000);
  assert.equal(updated.landing, 3500);

  assert.equal(store.remove('missing'), false);
  assert.equal(store.remove('id-2'), true);
  assert.equal(store.getRecords().length, 1);

  store.clear();
  assert.equal(store.getRecords().length, 0);
  assert.deepEqual(events, ['add', 'add', 'update', 'remove', 'clear']);

  unsubscribe();
  store.add(validInput());
  assert.deepEqual(events, ['add', 'add', 'update', 'remove', 'clear']);
});

test('records persist to storage and reload with the same ids and data', () => {
  const storage = fakePersistentStorage();
  const store = Store.createStore({
    storage,
    now: () => 100000,
    idFactory: () => 'id-1'
  });
  store.add(validInput({ route: 'HKG-PVG', aircraft: 'A320' }));

  const saved = JSON.parse(storage.getItem(Store.DEFAULT_KEY));
  assert.equal(saved.version, Store.SCHEMA_VERSION);
  assert.equal(saved.records.length, 1);
  assert.equal(saved.records[0].route, 'HKG-PVG');

  const reloaded = Store.createStore({ storage, now: () => 200000 });
  const records = reloaded.getRecords();
  assert.equal(records.length, 1);
  assert.equal(records[0].id, 'id-1');
  assert.equal(records[0].route, 'HKG-PVG');
  assert.equal(records[0].start, 1000);
});

test('extra fields survive updates, which is how future features can extend a record', () => {
  const store = Store.createStore({
    storage: fakePersistentStorage(),
    idFactory: () => 'id-1'
  });
  store.add(validInput({ route: 'HKG-PVG', crew: 'TW' }));
  store.update('id-1', { remarks: 'night flight' });
  const record = store.getRecords()[0];
  assert.equal(record.route, 'HKG-PVG');
  assert.equal(record.crew, 'TW');
  assert.equal(record.remarks, 'night flight');
});

test('invalid records are rejected and leave the store intact', () => {
  const store = Store.createStore({ storage: fakePersistentStorage() });
  assert.throws(() => store.add(validInput({ takeoff: 500 })));
  assert.equal(store.getRecords().length, 0);
  assert.throws(() => store.add(validInput({ start: 4000, shutdown: 4000 })));

  store.add(validInput());
  assert.throws(() => store.update(store.getRecords()[0].id, { landing: 5000, shutdown: 4000 }));
  assert.equal(store.getRecords()[0].landing, 3000);
  assert.equal(store.update('unknown', { landing: 3500 }), null);
});

test('initialRecords seed only an empty store, and invalid seeded rows are skipped', () => {
  const seeded = [
    { id: 'seed-1', ...validInput() },
    { id: 'bad', start: 10, takeoff: 20, landing: 15, shutdown: 30 }
  ];
  const memory = Store.createMemoryStorage();
  const store = Store.createStore({ storage: memory, initialRecords: seeded });
  assert.equal(store.getRecords().length, 1);
  assert.equal(store.getRecords()[0].id, 'seed-1');
  assert.equal(store.getStatus().persistent, false);

  const storage = fakePersistentStorage();
  const first = Store.createStore({ storage, idFactory: () => 'stored-id' });
  first.add(validInput());
  const second = Store.createStore({
    storage,
    initialRecords: [{ id: 'should-not-appear', ...validInput() }]
  });
  assert.equal(second.getRecords()[0].id, 'stored-id');
  assert.equal(second.getRecords().length, 1);
});

test('a bare array (legacy shape) is still readable', () => {
  const storage = fakePersistentStorage();
  storage.setItem(Store.DEFAULT_KEY, JSON.stringify([{ id: 'legacy', ...validInput() }]));
  const store = Store.createStore({ storage });
  assert.equal(store.getRecords().length, 1);
  assert.equal(store.getRecords()[0].id, 'legacy');
  // Missing metadata is filled in rather than dropping an otherwise valid row.
  assert.equal(Number.isFinite(store.getRecords()[0].createdAt), true);
  assert.equal(store.getRecords()[0].updatedAt, store.getRecords()[0].createdAt);
});

test('when persistence fails the store keeps working in memory and reports non-persistent', () => {
  const storage = fakePersistentStorage();
  const store = Store.createStore({ storage });
  let lastEvent = null;
  store.subscribe((event) => { lastEvent = event; });
  store.add(validInput());
  assert.equal(store.getStatus().persistent, true);

  storage.failWrites = true;
  store.add(validInput({ start: 5000, takeoff: 6000, landing: 7000, shutdown: 8000 }));
  assert.equal(store.getRecords().length, 2);
  assert.equal(store.getStatus().persistent, false);
  assert.equal(lastEvent.persistent, false);
});

test('the localStorage adapter is unavailable in Node and the store falls back to memory', () => {
  assert.equal(Store.createLocalStorageAdapter(), null);
  const store = Store.createStore({ idFactory: () => 'mem-1' });
  assert.equal(store.getStatus().persistent, false);
  const record = store.add(validInput());
  assert.equal(record.id, 'mem-1');
  assert.equal(store.getRecords().length, 1);
});

test('createMemoryStorage behaves like a tiny key/value store', () => {
  const memory = Store.createMemoryStorage({ a: '1' });
  assert.equal(memory.getItem('a'), '1');
  assert.equal(memory.getItem('missing'), null);
  memory.setItem('b', 2);
  assert.equal(memory.getItem('b'), '2');
  memory.removeItem('a');
  assert.equal(memory.getItem('a'), null);
  assert.equal(memory.persistent, false);
});

test('minimal real and simulator records are valid and old records default to real', () => {
  const storage = fakePersistentStorage();
  const store = Store.createStore({ storage, idFactory: (() => { let n = 0; return () => 'new-' + (++n); })() });
  const minimal = store.add({ start: 1000, shutdown: 5000 });
  assert.equal(minimal.kind, 'real');
  assert.equal(Object.prototype.hasOwnProperty.call(minimal, 'takeoff'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(minimal, 'landing'), false);

  const sim = store.add({ kind: 'sim', start: 6000, shutdown: 9000 });
  assert.equal(sim.kind, 'sim');
  assert.equal(Object.prototype.hasOwnProperty.call(sim, 'takeoff'), false);

  // A partial air pair is not a valid real record.
  assert.throws(() => store.add({ start: 10000, takeoff: 11000, shutdown: 15000 }));
  // A simulator record ignores stray air fields and normalizes them away.
  const normalized = store.add({ kind: 'sim', start: 20000, takeoff: 21000, landing: 22000, shutdown: 30000 });
  assert.equal(normalized.kind, 'sim');
  assert.equal(Object.prototype.hasOwnProperty.call(normalized, 'takeoff'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(normalized, 'landing'), false);
});

test('switching a complete real record to sim/minimal clears stale air fields on update', () => {
  const store = Store.createStore({ storage: fakePersistentStorage() });
  const complete = store.add(validInput());
  assert.equal(complete.kind, 'real');
  assert.equal(complete.takeoff, 2000);

  const minimal = store.update(complete.id, {
    kind: 'real',
    start: 1000,
    takeoff: null,
    landing: null,
    shutdown: 4000
  });
  assert.equal(minimal.kind, 'real');
  assert.equal(Object.prototype.hasOwnProperty.call(minimal, 'takeoff'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(minimal, 'landing'), false);

  store.add(validInput({ start: 5000, takeoff: 6000, landing: 7000, shutdown: 8000 }));
  const sim = store.update(complete.id, {
    kind: 'sim',
    start: 1000,
    takeoff: null,
    landing: null,
    shutdown: 4000
  });
  assert.equal(sim.kind, 'sim');
  assert.equal(Object.prototype.hasOwnProperty.call(sim, 'takeoff'), false);
});

test('old stored records without kind load as real; the payload is schema version 2', () => {
  const storage = fakePersistentStorage();
  storage.setItem(
    Store.DEFAULT_KEY,
    JSON.stringify({ version: 1, records: [{ id: 'old', ...validInput() }] })
  );
  const store = Store.createStore({ storage });
  assert.equal(store.getRecords().length, 1);
  assert.equal(store.getRecords()[0].kind, 'real');
  assert.equal(store.getRecords()[0].takeoff, 2000);
  store.add(validInput());
  const saved = JSON.parse(storage.getItem(Store.DEFAULT_KEY));
  assert.equal(saved.version, 2);
  assert.equal(Store.SCHEMA_VERSION, 2);
});
