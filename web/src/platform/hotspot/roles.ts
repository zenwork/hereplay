export function sessionHeading(title: string, role: 'Host' | 'Guest'): HTMLDivElement {
  const header = document.createElement('div')
  header.className = 'session-heading'
  const name = document.createElement('h2')
  name.textContent = title
  const badge = document.createElement('span')
  badge.className = 'session-role session-role--' + role.toLowerCase()
  const icon = document.createElement('span')
  icon.className = 'session-role-icon'
  icon.setAttribute('aria-hidden', 'true')
  badge.append(icon, role)
  header.append(name, badge)
  return header
}
