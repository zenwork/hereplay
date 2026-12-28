import { wordmark } from '../screens/parts'

export function button(label: string, action: () => void, kind: 'primary' | 'secondary' | 'text' = 'secondary') {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = kind
  element.textContent = label
  element.onclick = action
  return element
}

export function title(text: string, kind: 'h1' | 'h2' = 'h1') {
  const element = document.createElement(kind)
  element.className = kind === 'h1' ? 'type-title' : 'type-section'
  element.textContent = text
  return element
}

export function paragraph(text = '', className?: string) {
  const element = document.createElement('p')
  element.textContent = text
  if (className) element.className = className
  return element
}

export function option(label: string, value: string) {
  const element = document.createElement('option')
  element.textContent = label
  element.value = value
  return element
}

export function approvalCode(code: string): HTMLDivElement {
  const element = document.createElement('div')
  element.className = 'approval-code'
  element.textContent = code
  return element
}

export function page(root: HTMLElement, role?: 'Host' | 'Guest', back?: HTMLButtonElement) {
  const shell = document.createElement('section')
  shell.className = 'shell flow-shell'
  const header = document.createElement('header')
  header.innerHTML = wordmark
  if (role) {
    const badge = document.createElement('span')
    badge.className = 'session-role session-role--' + role.toLowerCase()
    badge.textContent = role
    header.append(badge)
  }
  if (back) header.append(back)
  const content = document.createElement('main')
  shell.append(header, content)
  root.replaceChildren(shell)
  window.scrollTo(0, 0)
  return { shell, content }
}
