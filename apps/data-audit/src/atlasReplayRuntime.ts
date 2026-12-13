import { join } from 'node:path';

// This is dependency/environment separation, not a sandbox for upstream code.
export function isolatedAtlasPython(root: string, parentEnv: NodeJS.ProcessEnv) {
  const home = join(root, 'exporter-home');
  const venv = join(root, 'exporter-venv');
  const env: NodeJS.ProcessEnv = { HOME: home, PIP_CONFIG_FILE: '/dev/null' };
  for (const key of ['PATH', 'LANG', 'LC_ALL', 'LC_CTYPE', 'SSL_CERT_FILE', 'SSL_CERT_DIR'])
    if (parentEnv[key] !== undefined) env[key] = parentEnv[key];
  return {
    home,
    env,
    executable: join(venv, 'bin', 'python'),
    venvArgs: ['-I', '-m', 'venv', venv],
    installArgs: [
      '-I',
      '-m',
      'pip',
      'install',
      '--disable-pip-version-check',
      '-r',
      'requirements.txt',
    ],
  };
}
