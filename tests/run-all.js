'use strict';

// Run the whole unit suite in one process (no child processes needed):
//   node tests/run-all.js
require('./time.test.js');
require('./entry.test.js');
require('./calc.test.js');
require('./store.test.js');
require('./demo.test.js');
