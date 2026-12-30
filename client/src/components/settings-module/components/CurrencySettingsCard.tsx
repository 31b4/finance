import { useMemo, useState } from 'react'
import { Button } from '../../common/button'
import { Select } from '../../common/select'
import { CURRENCIES, STORAGE_KEY } from '../constants'
import { getMasterCurrency } from '../settings.storage'
import { useUnsavedChanges } from '../../../navigation/UnsavedChanges'
import { useAlert } from '../../../context/AlertContext'
import { useLanguage } from '../../../context/LanguageContext'
import { SettingsSection } from './SettingsSection'

export function CurrencySettingsCard() {
  const { language, messages } = useLanguage()
  const copy = messages.settings.currency
  const currencyNames = useMemo(() => {
    if (language === 'en' || typeof Intl.DisplayNames !== 'function') return null
    try {
      return new Intl.DisplayNames([language], { type: 'currency' })
    } catch {
      return null
    }
  }, [language])
  const [savedCurrency, setSavedCurrency] = useState(getMasterCurrency)
  const [masterCurrency, setMasterCurrency] = useState(savedCurrency)
  const [isSaving, setIsSaving] = useState(false)
  const { showAlert } = useAlert()
  const dirty = masterCurrency !== savedCurrency
  useUnsavedChanges(dirty && !isSaving)

  const handleSave = () => {
    if (isSaving || !dirty) return
    setIsSaving(true)
    try {
      localStorage.setItem(STORAGE_KEY, masterCurrency)
      setSavedCurrency(masterCurrency)
      window.location.reload()
    } catch (error) {
      setIsSaving(false)
      showAlert({
        type: 'error',
        title: copy.saveErrorTitle,
        message: error instanceof Error ? error.message : copy.saveErrorFallback
      })
    }
  }

  return (
    <SettingsSection className="settings-currency" title={copy.title}>
      <div className="settings-row">
        <div className="settings-row-copy">
          <label htmlFor="master-currency" className="settings-row-label">
            {copy.mainCurrency}
          </label>
          <p className="settings-description">{copy.description}</p>
        </div>
        <div className="settings-currency-select">
          <Select
            id="master-currency"
            value={masterCurrency}
            disabled={isSaving}
            onChange={(e) => setMasterCurrency(e.target.value)}
          >
            {CURRENCIES.map((curr) => (
              <option key={curr.code} value={curr.code}>
                {curr.code} — {currencyNames?.of(curr.code) || curr.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {(dirty || isSaving) && (
        <div className="settings-save-bar">
          <p>{copy.saveNotice(masterCurrency)}</p>
          <Button
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={() => setMasterCurrency(savedCurrency)}
          >
            {copy.cancel}
          </Button>
          <Button size="sm" onClick={handleSave} disabled={isSaving}>
            {isSaving ? copy.saving : copy.save}
          </Button>
        </div>
      )}
    </SettingsSection>
  )
}
