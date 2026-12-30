import { Select } from '../../common/select'
import { LANGUAGES, useLanguage, type Language } from '../../../context/LanguageContext'
import { SettingsSection } from './SettingsSection'

export function LanguageCard() {
  const { language, setLanguage, messages } = useLanguage()
  const copy = messages.settings.language

  return (
    <SettingsSection className="settings-language" title={copy.title}>
      <div className="settings-row">
        <div className="settings-row-copy">
          <label htmlFor="display-language" className="settings-row-label">
            {copy.label}
          </label>
          <p className="settings-description">{copy.description}</p>
        </div>
        <div className="settings-currency-select">
          <Select
            id="display-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
          >
            {LANGUAGES.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </SettingsSection>
  )
}
