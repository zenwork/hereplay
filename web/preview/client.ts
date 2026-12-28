import '../src/tokens.css'
import '../src/style.css'
import './preview.css'
import { renderScreen } from '../src/platform/screens/screen'
import type { Frame } from './table'

const get = (id: string) => document.getElementById(id)!
const player = new URLSearchParams(location.search).get('seat')
const form = document.querySelector('form')!
const game = form.querySelector('select')!
const players = form.querySelector<HTMLInputElement>('[name=players]')!
const seed = form.querySelector<HTMLInputElement>('[name=seed]')!
get('mode').textContent = player ? 'Player ' + player : 'All seats'
if (player) document.body.classList.add('guest')

function controls({ games, settings }: NonNullable<Frame['controls']>) {
  const current = JSON.stringify(settings)
  if (!form.hidden && form.dataset.settings === current) return
  form.dataset.settings = current
  form.hidden = false
  game.replaceChildren(...games.map(item => new Option(item.title, item.id)))
  game.value = settings.game
  players.value = String(settings.players)
  seed.value = String(settings.seed)
  function limits() {
    const selected = games[game.selectedIndex]
    players.min = String(selected.minPlayers)
    players.max = String(selected.maxPlayers)
    players.value = String(Math.min(selected.maxPlayers, Math.max(selected.minPlayers, players.valueAsNumber)))
  }
  game.onchange = limits
  limits()
}

function connect() {
  const socket = new WebSocket('ws://' + location.host + '/table' + location.search)
  form.onsubmit = event => {
    event.preventDefault()
    socket.send(JSON.stringify({ restart: { game: game.value, players: players.valueAsNumber, seed: seed.valueAsNumber } }))
  }
  socket.onmessage = event => {
    const frame: Frame = JSON.parse(event.data)
    if (frame.controls) controls(frame.controls)
    get('title').textContent = frame.title
    get('status').textContent = '● Connected'
    get('revision').textContent = 'Revision ' + frame.revision
    const seats = get('seats')
    seats.replaceChildren()
    if (!frame.seats.length) seats.textContent = 'Waiting for this seat. Increase the player count on the laptop and restart.'
    for (const seat of frame.seats) {
      const card = document.createElement('section')
      card.className = 'card'
      card.dataset.theme = 'yellow'
      const label = document.createElement('div')
      label.className = 'label'
      label.textContent = 'Player ' + seat.player
      if (!player) {
        const link = document.createElement('a')
        link.href = '/?seat=' + seat.player
        link.target = '_blank'
        link.rel = 'noopener'
        link.textContent = 'Open seat ↗'
        label.append(link)
      }
      const screen = document.createElement('div')
      renderScreen(screen, seat.screen, action => {
        socket.send(JSON.stringify({ action, revision: frame.revision, player: seat.player }))
      })
      if (screen.querySelector('button')) card.classList.add('active')
      card.append(label, screen)
      seats.append(card)
    }
  }
  socket.onclose = event => {
    if (event.code === 1012) {
      location.reload()
      return
    }
    get('status').textContent = 'Reconnecting…'
    get('seats').replaceChildren()
    form.hidden = true
    setTimeout(connect, 1000)
  }
}
connect()
