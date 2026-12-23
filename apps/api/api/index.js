// Vercel function: every request is rewritten here (vercel.json) and handled by the compiled
// Nest application. `nest build` produces dist/ during the Vercel build (scripts/vercel-build.cjs).
module.exports = require('../dist/serverless.js').default;
