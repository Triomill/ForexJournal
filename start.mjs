import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const children = [];
let shuttingDown = false;

function launch(name, cwd, args) {
  const child = spawn(process.execPath, args, {
    cwd: path.join(__dirname, cwd),
    stdio: 'inherit',
  });

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[${name}] exited with code ${code ?? 0}`);
      shutdown(code ?? 0);
    }
  });

  children.push(child);
  return child;
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(exitCode), 250);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('Starting Forex Journal Backend (http://localhost:5000) & Frontend (http://localhost:5173)...');
launch('backend', 'backend', ['src/server.js']);
launch('frontend', 'frontend', ['node_modules/vite/bin/vite.js', '--host', 'localhost', '--port', '5173']);
