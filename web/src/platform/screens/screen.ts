import { dieFace, headingClass, scoreboard, total } from './parts'

export type Component =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string }
  | { type: 'die'; value: number }
  | { type: 'score'; label: string; value: number }
  | { type: 'button'; label: string; action: string }

export interface PlayerScreen {
  schema: 1
  components: Component[]
}

function validText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200
}

function hasKeys(value: object, ...names: string[]) {
  return Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key))
}

function validComponent(input: unknown): input is Component {
  if (!input || typeof input !== 'object') return false
  const c = input as Record<string, unknown>
  switch (c.type) {
    case 'heading':
    case 'text':
      return hasKeys(c, 'type', 'text') && validText(c.text)
    case 'die':
      return hasKeys(c, 'type', 'value') && Number.isInteger(c.value) && Number(c.value) >= 1 && Number(c.value) <= 6
    case 'score':
      return hasKeys(c, 'type', 'label', 'value') && validText(c.label) && Number.isSafeInteger(c.value)
    case 'button':
      return hasKeys(c, 'type', 'label', 'action') && validText(c.label) && validText(c.action) && /^[a-z0-9-]{1,48}$/.test(c.action)
    default:
      return false
  }
}

export function validateScreen(screen: unknown): asserts screen is PlayerScreen {
  if (!screen || typeof screen !== 'object' || !hasKeys(screen, 'schema', 'components') ||
      !('schema' in screen) || screen.schema !== 1 || !('components' in screen) ||
      !Array.isArray(screen.components) || screen.components.length < 1 || screen.components.length > 64 ||
      !screen.components.every(validComponent)) throw new Error('Unsupported player screen')
}

/** The renderer knows only the component vocabulary. It never imports a game. */
export function renderScreen(root: HTMLElement, screen: PlayerScreen, act: (action: string) => void) {
  root.replaceChildren()
  validateScreen(screen)
  const view = document.createElement('div')
  view.className = 'player-screen'
  let firstButton = true
  let firstHeading = true
  let actions: HTMLElement | undefined
  let turn: HTMLElement | undefined
  const { components } = screen
  for (let index = 0; index < components.length; index++) {
    const c = components[index]
    if (c.type !== 'button') actions = undefined
    if (c.type !== 'score') turn = undefined
    switch (c.type) {
      case 'button': {
        if (!actions) {
          actions = document.createElement('div')
          actions.className = 'actions'
          view.append(actions)
        }
        const button = document.createElement('button')
        button.className = firstButton ? 'primary' : 'secondary'
        firstButton = false
        button.textContent = c.label
        button.onclick = () => act(c.action)
        actions.append(button)
        break
      }
      case 'score': {
        // A run of scores is the scoreboard at the end of a screen, one big total on its own, or plain rows.
        const run = [c]
        for (let next = components[index + 1]; next?.type === 'score'; next = components[index + 1]) {
          run.push(next)
          index++
        }
        if (index === components.length - 1) view.append(scoreboard(run))
        else if (run.length === 1) (turn ?? view).append(total(c.label, c.value))
        else for (const { label, value } of run) {
          const row = document.createElement('div')
          row.className = 'score'
          const points = document.createElement('strong')
          points.textContent = String(value)
          row.append(label, points)
          view.append(row)
        }
        break
      }
      case 'die':
        turn = document.createElement('div')
        turn.className = 'turn'
        turn.append(dieFace(c.value))
        view.append(turn)
        break
      case 'heading': {
        const heading = document.createElement('h2')
        heading.className = firstHeading ? headingClass(c.text) : 'type-section'
        firstHeading = false
        heading.textContent = c.text
        view.append(heading)
        break
      }
      case 'text': {
        const line = document.createElement('p')
        line.textContent = c.text
        view.append(line)
      }
    }
  }
  for (const group of view.querySelectorAll('.actions')) {
    if (group.childElementCount >= 3) group.firstElementChild?.classList.replace('primary', 'secondary')
  }
  root.append(view)
}
