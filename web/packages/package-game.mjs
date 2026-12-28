import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build, createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const signing = resolve(root, '../.hereplay-test')
const privateKeyPath = resolve(signing, 'publisher.pem')
const publicKeyPath = resolve(signing, 'publisher.spki')
const [gameId, version] = process.argv.slice(2)

async function testKey() {
  await mkdir(signing, { recursive: true, mode: 0o700 })
  let pem
  try {
    pem = await readFile(privateKeyPath)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    const generated = privateKey.export({ type: 'pkcs8', format: 'pem' })
    try {
      await writeFile(privateKeyPath, generated, { flag: 'wx', mode: 0o600 })
    } catch (writeError) {
      if (writeError.code !== 'EEXIST') throw writeError
    }
    pem = await readFile(privateKeyPath)
  }
  const privateKey = createPrivateKey(pem)
  const publicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'der' }).toString('base64')
  await writeFile(publicKeyPath, publicKey)
  return privateKey
}

if (gameId === '--key-only') {
  await testKey()
} else {
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(gameId ?? '') ||
      !/^[1-9][0-9]{0,3}\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/.test(version ?? '')) {
    throw new Error('Supply a game ID and a version such as bank-or-roll 1.0.0.')
  }
  const entry = resolve(root, 'src/games', gameId, 'preview.ts')
  const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  let metadata
  try {
    metadata = (await vite.ssrLoadModule('/src/games/' + gameId + '/preview.ts')).default
  } finally {
    await vite.close()
  }
  if (metadata.id !== gameId) throw new Error('The module ID must match its directory.')
  const built = await build({
    root, configFile: false, publicDir: false, logLevel: 'warn',
    build: {
      target: 'es2022', write: false, minify: false,
      lib: { entry, name: 'HereplayPackage', formats: ['iife'] },
      rollupOptions: { output: { exports: 'named' } },
    },
  })
  const { output } = Array.isArray(built) ? built[0] : built
  if (output.length !== 1 || output[0].type !== 'chunk' || output[0].imports.length) {
    throw new Error('This package format expects one self-contained game module.')
  }
  const script = Buffer.from(output[0].code)
  if (script.length > 128 * 1024) throw new Error('Game module exceeds 128 KiB.')
  const manifest = {
    format: 1, gameId, title: metadata.title, edition: Number(version.split('.')[0]), version,
    hostApi: 1, screenSchema: 1, saveFormat: 1,
    minPlayers: metadata.minPlayers, maxPlayers: metadata.maxPlayers,
    entry: 'game.js', bytes: script.length, sha256: createHash('sha256').update(script).digest('hex'),
    ...(metadata.roundScopedActions === true ? { roundScopedActions: true } : {}),
  }
  const bytes = Buffer.from(JSON.stringify(manifest))
  const privateKey = await testKey()
  const envelope = {
    manifest: bytes.toString('base64'),
    signature: sign('sha256', bytes, privateKey).toString('base64'),
    module: script.toString('base64'),
  }
  const directory = resolve(root, '../build/game-packages')
  await mkdir(directory, { recursive: true })
  const destination = resolve(directory, gameId + '-' + version + '.hereplay')
  await writeFile(destination, JSON.stringify(envelope))
  console.log(destination)
}
