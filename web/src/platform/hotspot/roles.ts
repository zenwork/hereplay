export function sessionHeading(title: string, role: 'Host' | 'Guest'): HTMLDivElement {
  const header = document.createElement('div')
  header.className = 'session-heading'
  const name = document.createElement('h2')
  name.className = 'type-title'
  name.textContent = title
  const badge = document.createElement('span')
  badge.className = 'session-role session-role--' + role.toLowerCase()
  badge.textContent = role
  header.append(name, badge)
  return header
}

/** The approval code, set large so two people can compare it across a table. */
export function approvalCode(code: string): HTMLDivElement {
  const element = document.createElement('div')
  element.className = 'approval-code'
  element.textContent = code
  return element
}

/** Color the whole section: a game's color, or the app's gray when no game is open. */
export function setTheme(element: HTMLElement, theme?: 'yellow') {
  const section = element.closest<HTMLElement>('.host-pilot') ?? element
  if (theme) section.dataset.theme = theme
  else delete section.dataset.theme
}
