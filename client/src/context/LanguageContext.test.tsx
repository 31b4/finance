import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LANGUAGE_STORAGE_KEY, LanguageProvider, useLanguage } from './LanguageContext'
import { ThemeProvider } from './ThemeContext'
import { PrivacyProvider } from './PrivacyContext'
import { AlertProvider } from './AlertContext'
import Settings from '../components/settings-module/Settings'

vi.mock('../components/settings-module/useSettingsMobile', () => ({ useSettingsMobile: () => false }))

const browserStorage = localStorage
const menus = { dashboard: true, accounts: true, analytics: true, investments: true, recurring: true }

function LanguageStatus() {
  const { language } = useLanguage()
  return <p>{language}</p>
}

function renderSettings() {
  return render(
    <LanguageProvider>
      <ThemeProvider>
        <PrivacyProvider>
          <AlertProvider>
            <Settings />
          </AlertProvider>
        </PrivacyProvider>
      </ThemeProvider>
    </LanguageProvider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('localStorage', browserStorage)
  localStorage.clear()
  document.documentElement.lang = ''
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/settings/navigation')) {
      return Response.json({ visible_menus: menus, updated_at: 1 })
    }
    if (url.includes('/categories')) {
      return Response.json([])
    }
    return Response.json({})
  }))
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('LanguageContext', () => {
  it('defaults to English and falls back to English for unknown stored values', () => {
    const view = render(<LanguageProvider><LanguageStatus /></LanguageProvider>)
    expect(screen.getByText('en')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    view.unmount()

    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'fr')
    render(<LanguageProvider><LanguageStatus /></LanguageProvider>)
    expect(screen.getByText('en')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('switches Settings immediately to Simplified Chinese, persists across remount, and switches back', async () => {
    const view = renderSettings()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument())
    expect(screen.getByLabelText('Display language')).toHaveValue('en')
    expect(screen.getByRole('option', { name: 'HUF — Hungarian Forint' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Display language'), { target: { value: 'zh-CN' } })
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(screen.getByLabelText('界面语言')).toHaveValue('zh-CN')
    expect(screen.getByRole('option', { name: 'HUF — 匈牙利福林' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'EUR — 欧元' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '外观' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '语言' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '隐私' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '货币' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '导航' })).toBeInTheDocument()

    view.unmount()
    renderSettings()
    await waitFor(() => expect(screen.getByRole('heading', { name: '语言' })).toBeInTheDocument())
    expect(screen.getByLabelText('界面语言')).toHaveValue('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')

    fireEvent.change(screen.getByLabelText('界面语言'), { target: { value: 'en' } })
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByLabelText('Display language')).toHaveValue('en')
    expect(screen.getByRole('option', { name: 'HUF — Hungarian Forint' })).toBeInTheDocument()
  })
})
