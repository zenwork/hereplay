import { createServer as httpServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { build, createServer } from 'vite'
import { WebSocketServer, WebSocket } from 'ws'

const host = '127.0.0.1'
const port = 4174
const usb = process.argv.includes('--usb')
const phoneSeat = Number(process.env.SEAT || 2)
if (!Number.isInteger(phoneSeat) || phoneSeat < 1 || phoneSeat > 10) throw Error('SEAT must be 1–10')
const adb = (...args) => execFileSync(process.env.ADB || 'adb',
  [process.env.ANDROID_SERIAL ? '-s' : '-d', ...(process.env.ANDROID_SERIAL ? [process.env.ANDROID_SERIAL] : []), ...args],
  { encoding: 'utf8', timeout: 10000 }).trim()
if (usb) adb('get-state')

// Only the compiled renderer is served. Vite and the game modules stay on the laptop.
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const clients = new Map()
let table
let files
async function reload() {
  const { createTable } = await vite.ssrLoadModule('/preview/catalog.ts')
  const next = createTable(table?.settings)
  const { output } = await build({
    root: 'preview', publicDir: false, configFile: false, logLevel: 'warn',
    build: { write: false, minify: false, rollupOptions: { output: {
      entryFileNames: 'client.js', assetFileNames: '[name][extname]',
    } } },
  })
  files = new Map(output.map(item => ['/' + item.fileName, item.type === 'chunk' ? item.code : item.source]))
  table = next
  for (const socket of clients.keys()) socket.close(1012, 'Preview changed')
  console.log('Ready ·', table.frame().title, '· seed', table.settings.seed)
}

function send(socket) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(table.frame(clients.get(socket))))
}

const servers = []
async function listen(number, fixedSeat) {
  const authority = host + ':' + number
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  const server = httpServer((req, res) => {
    const path = req.url.split('?')[0]
    const body = files.get(path === '/' ? '/index.html' : path)
    if (req.headers.host !== authority || req.method !== 'GET' || !body) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': (path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : path.endsWith('.woff2') ? 'font/woff2' : 'text/html') + (path.endsWith('.woff2') ? '' : '; charset=utf-8'),
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; connect-src ws://" + authority + "; frame-ancestors 'none'",
    })
    res.end(body)
  })
  server.on('upgrade', (req, socket, head) => {
    const match = /^\/table(?:\?seat=([1-9]|10))?$/.exec(req.url)
    if (!match || req.headers.host !== authority || req.headers.origin !== 'http://' + authority ||
        (fixedSeat && Number(match[1]) !== fixedSeat)) return socket.destroy()
    const seat = match[1] ? Number(match[1]) : undefined
    wss.handleUpgrade(req, socket, head, ws => {
      clients.set(ws, seat)
      console.log('Connected ·', seat ? 'Player ' + seat : 'All seats', fixedSeat ? '· USB' : '· laptop')
      ws.on('close', () => clients.delete(ws))
      ws.on('error', () => ws.terminate())
      ws.on('message', raw => {
        if (ws.readyState !== WebSocket.OPEN) return
        try {
          if (table.receive(seat, JSON.parse(raw.toString()))) {
            for (const client of clients.keys()) send(client)
          } else send(ws)
        } catch (error) {
          console.error(error)
          ws.close(1008)
        }
      })
      send(ws)
    })
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(number, host, resolve))
  servers.push(server)
}

const reverse = 'tcp:' + (port + 1)
let mapped = false
async function stop() {
  if (mapped) {
    mapped = false
    try { adb('reverse', '--remove', reverse) } catch { console.warn('USB disconnected before cleanup.') }
  }
  for (const ws of clients.keys()) ws.terminate()
  for (const server of servers) server.close()
  await vite.close()
}

try {
  await reload()
  await listen(port)
  console.log('Laptop · http://' + host + ':' + port + '/')
  if (usb) {
    await listen(port + 1, phoneSeat)
    adb('reverse', '--no-rebind', reverse, reverse)
    mapped = true
    const url = 'http://' + host + ':' + (port + 1) + '/?seat=' + phoneSeat
    console.log('Phone ·', url)
    adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url)
  }
  let timer
  let pending = Promise.resolve()
  vite.watcher.on('all', (event, path) => {
    if (!/\/(src|preview)\/.*\.(ts|css|html)$/.test(path) || path.includes('/node_modules/') || path.endsWith('.test.ts')) return
    clearTimeout(timer)
    timer = setTimeout(() => { pending = pending.then(reload).catch(console.error) }, 150)
  })
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop)
} catch (error) {
  await stop()
  throw error
}
