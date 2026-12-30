export const en = {
  app: {
    brandSubtitle: 'Self-hosted',
    homeAriaLabel: 'Finance home',
    skipToContent: 'Skip to content',
    pageNotFound: 'Page not found',
    searchLabel: 'Search everything',
    searchButtonText: 'Search everything…',
    mainNavAriaLabel: 'Main navigation',
    mobileNavAriaLabel: 'Mobile navigation',
    moreNavAriaLabel: 'More navigation',
    more: 'More',
    newTransaction: 'New transaction',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
    switchToLightMode: 'Switch to light mode',
    switchToDarkMode: 'Switch to dark mode',
    showValues: 'Show values',
    hideValues: 'Hide values',
    sections: {
      dashboard: 'Dashboard',
      accounts: 'Accounts',
      analytics: 'Analytics',
      investments: 'Investments',
      recurring: 'Recurring',
      settings: 'Settings',
    },
    datasets: {
      accounts: 'Accounts',
      transactions: 'Period transactions',
      upcoming: 'Upcoming transactions',
      history: 'Transaction history',
      categories: 'Categories',
      exchangeRates: 'Exchange rates',
      forecasts: 'Financial forecasts',
      netWorth: 'Net worth',
      investment: 'Investment value',
      portfolio: 'Investment portfolio',
    },
  },
  settings: {
    title: 'Settings',
    areasAriaLabel: 'Settings areas',
    areas: {
      general: 'General',
      categories: 'Categories',
      data: 'Data export',
      advanced: 'Advanced',
      navigation: 'Navigation',
    },
    advancedDescription: 'Maintenance tools. You won’t need these in normal use.',
    language: {
      title: 'Language',
      label: 'Display language',
      description: 'Applies immediately to translated interface text.',
    },
    appearance: {
      title: 'Appearance',
      displayMode: 'Display mode',
      displayModeDescription: 'Applies to every theme',
      displayModes: {
        dark: 'dark',
        light: 'light',
      },
      colorTheme: 'Color theme',
      colorThemeDescription: 'Choose the colors used throughout the app.',
      themes: {
        emerald: {
          name: 'Original',
          description: 'Default finance theme with blue accents',
        },
        mono: {
          name: 'Monochrome',
          description: 'Neutral surfaces with meaningful color accents',
        },
        redfilter: {
          name: 'Red Filter',
          description: 'Red surfaces with meaningful color accents',
        },
      },
    },
    privacy: {
      title: 'Privacy',
      hideOnStartup: 'Hide on startup',
      description: 'What stays hidden when you open the app. The eye icon in the header shows or hides every value at any time.',
      mobileHint: 'The eye icon in the header shows or hides every value at any time.',
      groupAriaLabel: 'Privacy setting on startup',
      options: {
        none: 'Nothing',
        all: 'Everything',
        networth: 'Net worth',
      },
    },
    currency: {
      title: 'Currency',
      mainCurrency: 'Main currency',
      description: 'Used for net worth, statistics and all totals. Accounts in other currencies are converted.',
      saveNotice: (currency: string) => `Totals will be shown in ${currency}. The app reloads after saving.`,
      cancel: 'Cancel',
      saving: 'Saving...',
      save: 'Save currency',
      saveErrorTitle: 'Currency not saved',
      saveErrorFallback: 'Could not save your main currency.',
    },
    navigation: {
      title: 'Navigation',
      description: 'Hidden sections disappear from desktop and mobile navigation.',
      alwaysShown: 'Always shown',
      toggleSection: (label: string) => `Toggle ${label}`,
      saveErrorTitle: 'Navigation not saved',
      saveErrorFallback: 'Failed to save navigation settings.',
      items: {
        dashboard: {
          label: 'Dashboard',
          description: 'Always available as the app start page',
        },
        accounts: {
          label: 'Accounts',
          description: 'Manage, archive, and restore accounts',
        },
        analytics: {
          label: 'Analytics',
          description: 'Trends, charts, and insights',
        },
        investments: {
          label: 'Investments',
          description: 'Portfolio and holdings',
        },
        recurring: {
          label: 'Recurring',
          description: 'Scheduled transactions',
        },
      },
    },
  },
}

type Widen<T> = T extends (...args: infer A) => string
  ? (...args: A) => string
  : T extends string
    ? string
    : { [K in keyof T]: Widen<T[K]> }

export type Messages = Widen<typeof en>
