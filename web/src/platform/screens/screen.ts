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
  let firstButton = true
  for (const c of screen.components) {
    switch (c.type) {
      case 'button': {
        const button = document.createElement('button')
        button.className = firstButton ? 'primary' : 'secondary'
        firstButton = false
        button.textContent = c.label
        button.onclick = () => act(c.action)
        root.append(button)
        break
      }
      case 'score': {
        const row = document.createElement('div')
        row.className = 'score'
        const points = document.createElement('strong')
        points.textContent = String(c.value)
        row.append(c.label, points)
        root.append(row)
        break
      }
      case 'die': {
        const die = document.createElement('div')
        die.className = 'dice'
        die.textContent = String(c.value)
        root.append(die)
        break
      }
      default: {
        const line = document.createElement(c.type === 'heading' ? 'h2' : 'p')
        line.textContent = c.text
        root.append(line)
      }
    }
  }
}
