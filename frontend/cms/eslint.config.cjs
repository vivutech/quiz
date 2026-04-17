const coreWebVitals = require('eslint-config-next/core-web-vitals');

module.exports = [
  ...coreWebVitals,
  {
    rules: {
      // Existing codebase patterns; revisit to harden over time.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/purity': 'off',
    },
  },
];

