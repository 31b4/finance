import { usePrivacy, type PrivacyStartupMode } from '../../../context/PrivacyContext'
import { useLanguage } from '../../../context/LanguageContext'
import { SettingsSection } from './SettingsSection'

const privacyOptionIds: PrivacyStartupMode[] = ['none', 'all', 'networth']

export function PrivacyCard() {
  const { privacyStartupMode, setPrivacyStartupMode } = usePrivacy()
  const { messages } = useLanguage()
  const copy = messages.settings.privacy
  return (
    <SettingsSection title={copy.title}>
      <div className="settings-row settings-privacy-row">
        <div className="settings-row-copy">
          <p className="settings-row-label">{copy.hideOnStartup}</p>
          <p className="settings-description">{copy.description}</p>
        </div>
        <div className="settings-segments" role="group" aria-label={copy.groupAriaLabel}>
          {privacyOptionIds.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={privacyStartupMode === id}
              onClick={() => setPrivacyStartupMode(id)}
            >
              {copy.options[id]}
            </button>
          ))}
        </div>
      </div>
      <p className="px-4 pb-4 text-xs text-muted-foreground lg:hidden">{copy.mobileHint}</p>
    </SettingsSection>
  )
}
