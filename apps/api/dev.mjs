import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const compiler = spawn(
  process.execPath,
  [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json', '--watch'],
  { stdio: 'inherit' },
);
const server = spawn(
  process.execPath,
  ['--watch', '--env-file-if-exists=../../.env', 'dist/main.js'],
  { stdio: 'inherit' },
);

let stopping = false;
function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  compiler.kill();
  server.kill();
}

for (const child of [compiler, server]) {
  child.on('error', (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on('exit', (code) => stop(code ?? 1));
}
process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));
