/*!
 * SkyLog · storage layer
 * A small, framework-free store with an explicit persistence boundary.
 *
 * - Records are stored as { version, records: [...] } in localStorage.
 * - If localStorage is unavailable (or throws), the store transparently falls
 *   back to memory and reports `persistent: false` so the UI can tell the user.
 * - A future backend / account sync can replace the storage adapter without
 *   touching the calculation engine or the UI.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SkyLog = root.SkyLog || {};
    root.SkyLog.Store = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_KEY = 'skylog.data.v1';
  var SCHEMA_VERSION = 2;

  function createMemoryStorage(initial) {
    var map = new Map();
    if (initial && typeof initial === 'object') {
      Object.keys(initial).forEach(function (key) {
        map.set(key, String(initial[key]));
      });
    }
    return {
      persistent: false,
      getItem: function (key) {
        return map.has(key) ? map.get(key) : null;
      },
      setItem: function (key, value) {
        map.set(key, String(value));
      },
      removeItem: function (key) {
        map.delete(key);
      }
    };
  }

  function createLocalStorageAdapter() {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      var ls = window.localStorage;
      var probe = '__skylog_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return {
        persistent: true,
        getItem: function (key) {
          return ls.getItem(key);
        },
        setItem: function (key, value) {
          ls.setItem(key, value);
        },
        removeItem: function (key) {
          ls.removeItem(key);
        }
      };
    } catch (err) {
      return null;
    }
  }

  function isValidRecord(record) {
    if (!record || !Number.isFinite(record.start) || !Number.isFinite(record.shutdown)) return false;
    if (record.shutdown <= record.start) return false;
    if (record.kind === 'sim') return true;

    var hasTakeoff = Number.isFinite(record.takeoff);
    var hasLanding = Number.isFinite(record.landing);
    if (hasTakeoff !== hasLanding) return false;
    if (!hasTakeoff) return true;
    return (
      record.start <= record.takeoff &&
      record.takeoff <= record.landing &&
      record.landing <= record.shutdown
    );
  }

  function cloneRecord(record) {
    var copy = {};
    Object.keys(record).forEach(function (key) {
      copy[key] = record[key];
    });
    return copy;
  }

  function createStore(options) {
    options = options || {};
    var key = options.key || DEFAULT_KEY;
    var nowFn = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
    var idFactory = typeof options.idFactory === 'function' ? options.idFactory : defaultId;
    var storage = Object.prototype.hasOwnProperty.call(options, 'storage')
      ? options.storage
      : createLocalStorageAdapter();

    if (!storage) storage = createMemoryStorage();

    var persistent = Boolean(storage.persistent);
    var listeners = [];
    var records = [];

    function defaultId() {
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
      return 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    }

  function normalizeRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var record = cloneRecord(raw);
    record.kind = record.kind === 'sim' ? 'sim' : 'real';
    if (record.kind === 'sim') {
      delete record.takeoff;
      delete record.landing;
    } else {
      if (record.takeoff == null) delete record.takeoff;
      if (record.landing == null) delete record.landing;
    }
    if (!isValidRecord(record)) return null;
      if (typeof record.id !== 'string' || !record.id) record.id = idFactory();
      if (!Number.isFinite(record.createdAt)) record.createdAt = nowFn();
      if (!Number.isFinite(record.updatedAt)) record.updatedAt = record.createdAt;
      return record;
    }

    function normalizeList(list) {
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var record = normalizeRecord(list[i]);
        if (record) out.push(record);
      }
      return out;
    }

    /**
     * Loads either the current { version, records } shape, a bare array
     * (legacy), or falls back to `initialRecords` when the storage is empty.
     * Future schema migrations belong here.
     */
    function load() {
      var raw = null;
      try {
        raw = storage.getItem(key);
      } catch (err) {
        raw = null;
        persistent = false;
      }

      if (raw != null && raw !== '') {
        try {
          var parsed = JSON.parse(raw);
          var list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.records) ? parsed.records : null;
          if (list) return normalizeList(list);
        } catch (err) {
          // Corrupted data is left untouched until the next save; start clean.
        }
      }

      if (Array.isArray(options.initialRecords)) {
        var seeded = normalizeList(options.initialRecords);
        records = seeded;
        save();
        return seeded;
      }
      return [];
    }

    function save() {
      var payload = JSON.stringify({ version: SCHEMA_VERSION, records: records });
      try {
        storage.setItem(key, payload);
      } catch (err) {
        // Quota exceeded / private mode restrictions: keep working in memory.
        persistent = false;
      }
    }

    function notify(reason, record) {
      var snapshot = getRecords();
      listeners.slice().forEach(function (listener) {
        try {
          listener({
            records: snapshot,
            persistent: persistent,
            reason: reason,
            record: record ? cloneRecord(record) : null
          });
        } catch (err) {
          if (typeof console !== 'undefined' && console.error) console.error(err);
        }
      });
    }

    function getRecords() {
      return records.map(cloneRecord);
    }

    function getStatus() {
      return {
        persistent: persistent,
        key: key,
        count: records.length
      };
    }

    function add(input) {
      if (!input || typeof input !== 'object') throw new Error('Cannot save an empty record.');
      var candidate = cloneRecord(input);
      candidate.id = idFactory();
      var stamp = nowFn();
      candidate.createdAt = stamp;
      candidate.updatedAt = stamp;
      var record = normalizeRecord(candidate);
      if (!record) throw new Error('The record has invalid timestamps.');
      records.push(record);
      save();
      notify('add', record);
      return cloneRecord(record);
    }

    /**
     * Updates the known fields plus any extra fields on the passed patch. Extra
     * fields are preserved for future features (route, aircraft, remarks...).
     */
    function update(id, patch) {
      if (!patch || typeof patch !== 'object') return null;
      var index = -1;
      for (var i = 0; i < records.length; i++) {
        if (records[i].id === id) {
          index = i;
          break;
        }
      }
      if (index === -1) return null;

      var existing = records[index];
      var merged = cloneRecord(existing);
      Object.keys(patch).forEach(function (field) {
        merged[field] = patch[field];
      });
      merged.id = existing.id;
      merged.createdAt = existing.createdAt;
      merged.updatedAt = nowFn();

      var record = normalizeRecord(merged);
      if (!record) throw new Error('The updated record has invalid timestamps.');
      records[index] = record;
      save();
      notify('update', record);
      return cloneRecord(record);
    }

    function remove(id) {
      var next = records.filter(function (record) {
        return record.id !== id;
      });
      if (next.length === records.length) return false;
      records = next;
      save();
      notify('remove', null);
      return true;
    }

    function clear() {
      if (records.length === 0) return;
      records = [];
      save();
      notify('clear', null);
    }

    function subscribe(listener) {
      if (typeof listener !== 'function') throw new Error('subscribe() expects a function.');
      listeners.push(listener);
      return function unsubscribe() {
        listeners = listeners.filter(function (fn) {
          return fn !== listener;
        });
      };
    }

    records = load();

    return {
      key: key,
      getRecords: getRecords,
      getStatus: getStatus,
      add: add,
      update: update,
      remove: remove,
      clear: clear,
      subscribe: subscribe
    };
  }

  return {
    DEFAULT_KEY: DEFAULT_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    createStore: createStore,
    createMemoryStorage: createMemoryStorage,
    createLocalStorageAdapter: createLocalStorageAdapter,
    isValidRecord: isValidRecord
  };
});
