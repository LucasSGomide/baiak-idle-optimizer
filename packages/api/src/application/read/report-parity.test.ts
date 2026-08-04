import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO_ROOT = join(__dirname, '..', '..', '..', '..', '..');
const CAPTURE_TOOLS = join(REPO_ROOT, 'tools', 'socket-capture');

function makeSut() {
  const spec = readFileSync(join(__dirname, 'report-parity.integration.test.ts'), 'utf8');

  return { sut: spec.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '') };
}

/**
 * The gate is a **migration check, not a permanent invariant**. Its expected numbers are frozen in
 * a committed fixture precisely so the gate never runs Python — and so the script can be deleted.
 *
 * `sink.py` followed it out with roadmap 19: the API holds the recording window now. The userscript
 * is the last thing in this folder, and it is Node and a browser away from Python entirely.
 */
describe('Python retirement', () => {
  it('should assert against a fixture rather than shelling out to Python', () => {
    const { sut } = makeSut();

    // No process is spawned and no interpreter is required — the numbers are constants now.
    expect(sut).not.toMatch(/child_process/);
    expect(sut).not.toMatch(/spawn|execFile|execSync/);
    expect(sut).not.toMatch(/python/i);
    expect(sut).toMatch(/report-parity\.mock/);
  });

  it('should have deleted every Python file here, and its bytecode cache with them', () => {
    expect(existsSync(join(CAPTURE_TOOLS, 'report.py'))).toBe(false);
    // Recording is the API's: it holds the window, takes the frames and finalises on its own timer.
    expect(existsSync(join(CAPTURE_TOOLS, 'sink.py'))).toBe(false);
    expect(existsSync(join(CAPTURE_TOOLS, '__pycache__'))).toBe(false);
  });

  it('should keep the userscript and its self-test, which are what still records', () => {
    expect(existsSync(join(CAPTURE_TOOLS, 'baiak-socket-capture.user.js'))).toBe(true);
    expect(existsSync(join(CAPTURE_TOOLS, 'selftest.mjs'))).toBe(true);
  });
});
