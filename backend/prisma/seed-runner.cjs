const path = require('path');

// Chạy seed TypeScript ổn định trên cả Windows và trong Docker (Alpine).
require('ts-node').register({
  transpileOnly: true,
  project: path.join(__dirname, '..', 'tsconfig.json'),
});

require('./seed.ts');

