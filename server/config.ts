// Konfigurasi Flaekis SIA. Nilai dari environment variable; berkas .env
// dimuat otomatis oleh Bun sehingga tidak perlu parser sendiri.
import fs from 'node:fs'
import path from 'node:path'

export interface Config {
  /** 0 = biarkan sistem operasi memilih port bebas. */
  port: number
  databaseFile: string
  clientOrigin: string
  companyName: string
  operatorName: string
  staticDir: string | null
  /** Folder foto menu yang diunggah kasir/admin (default: public/menu di folder proyek). */
  menuPhotoDir: string
  companyId: number
  version: string
}

const FALLBACK_DATABASE_NAME = 'flaekis.sqlite'

export function loadConfig(): Config {
  const getVar = (key: string): string | null => {
    const value = process.env[key]
    return value !== undefined && value.trim() !== '' ? value.trim() : null
  }

  const portRaw = getVar('PORT')
  const port = portRaw && /^\d+$/.test(portRaw.trim()) ? Number(portRaw.trim()) : 0

  const explicitDb = getVar('DATABASE_FILE')
  const databaseFile = resolveDatabaseFile(explicitDb)

  return {
    port,
    databaseFile,
    clientOrigin: getVar('CLIENT_ORIGIN') ?? '',
    companyName: getVar('COMPANY_NAME') ?? 'Flakies Kediri',
    operatorName: getVar('OPERATOR_NAME') ?? 'Operator',
    staticDir: getVar('STATIC_DIR'),
    menuPhotoDir: path.resolve(getVar('MENU_PHOTO_DIR') || path.join('public', 'menu')),
    companyId: 1,
    version: readVersion()
  }
}

function resolveDatabaseFile(explicit: string | null): string {
  return explicit?.trim() ? explicit.trim() : path.join('database', FALLBACK_DATABASE_NAME)
}

function readVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'))
    if (typeof pkg.version === 'string' && pkg.version.trim() !== '') return pkg.version
  } catch {
    /* diabaikan */
  }
  return '1.0.0'
}

/** Folder tempat database berada. */
export function dataDirOf(databaseFile: string): string {
  const parent = path.dirname(databaseFile)
  return parent === '' ? '.' : parent
}
