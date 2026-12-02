#!/usr/bin/env node
import { main } from '../src/cli.js';

main(process.argv.slice(2)).catch((err) => {
  console.error('\n✗ ' + (err && err.message ? err.message : err));
  if (process.env.TIDEWIRE_DEBUG) console.error(err);
  process.exit(1);
});
