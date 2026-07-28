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
 * a committed fixture precisely so CI never runs Python — and so the script can be deleted.
 */
describe('report.py retirement', () => {
  it('should assert against a fixture rather than shelling out to Python', () => {
    const { sut } = makeSut();

    // No process is spawned and no interpreter is required — the numbers are constants now.
    expect(sut).not.toMatch(/child_process/);
    expect(sut).not.toMatch(/spawn|execFile|execSync/);
    expect(sut).not.toMatch(/python/i);
    expect(sut).toMatch(/report-parity\.fixture\.json/);
  });

  it('should have deleted the reporting script and its bytecode cache', () => {
    expect(existsSync(join(CAPTURE_TOOLS, 'report.py'))).toBe(false);
    expect(existsSync(join(CAPTURE_TOOLS, '__pycache__'))).toBe(false);
  });

  it('should keep the capture path — sink.py and the userscript are not being retired', () => {
    expect(existsSync(join(CAPTURE_TOOLS, 'sink.py'))).toBe(true);
    expect(existsSync(join(CAPTURE_TOOLS, 'baiak-socket-capture.user.js'))).toBe(true);
  });
});
