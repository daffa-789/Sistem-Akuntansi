// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, tick, unmount } from 'svelte'
import LoginView from './LoginView.svelte'

// Vitest memilih build server Svelte (mount tidak tersedia); paksa build client untuk jsdom.
// @ts-expect-error - entry client Svelte sengaja dipakai untuk runtime jsdom.
vi.mock('svelte', async () => import('../../node_modules/svelte/src/index-client.js'))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('LoginView', () => {
  it('mengisi akun demo dan mengirim kredensial ke endpoint login', async () => {
    const user = { id: 2, name: 'Administrator', email: 'admin@flaekis.local', role: 'ADMIN' }
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ user })
    }))
    vi.stubGlobal('fetch', fetchMock)
    const onLogin = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const instance = mount(LoginView, { target: container, props: { onLogin } })

    const accountButton = Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Administrator'))
    expect(accountButton).toBeTruthy()
    accountButton!.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await tick()
    const password = container.querySelector('input[type="password"]') as HTMLInputElement
    expect(password.value).toBe('flaekis2026')

    const submit = Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Masuk')) as HTMLButtonElement
    submit.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await tick()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onLogin).toHaveBeenCalledWith(user)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/auth/login')
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'admin@flaekis.local',
      password: 'flaekis2026'
    })
    unmount(instance)
  })

  it('menampilkan pilihan Kasir dan Administrator saja', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ user: { id: 1, name: 'Kasir', email: 'kasir@flaekis.local', role: 'KASIR' } })
    }))
    vi.stubGlobal('fetch', fetchMock)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const instance = mount(LoginView, { target: container, props: { onLogin: vi.fn() } })

    const buttons = Array.from(container.querySelectorAll('button'))
    const kasir = buttons.find((button) => button.textContent?.includes('Kasir'))
    const admin = buttons.find((button) => button.textContent?.includes('Administrator'))
    expect(kasir).toBeTruthy()
    expect(admin).toBeTruthy()
    expect(buttons.filter((button) => button.className.includes('login-demo') || button.title.startsWith('Masuk sebagai'))).toHaveLength(2)

    kasir!.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await tick()
    const email = container.querySelector('input[type="email"]') as HTMLInputElement
    expect(email.value).toBe('kasir@flaekis.local')
    unmount(instance)
  })
})
