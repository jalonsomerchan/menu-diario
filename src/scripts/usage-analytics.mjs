// Anonymous opening count only, deliberately independent of authentication and route state.
const ORIGIN = 'https://menudiario2.alon.one'
const ENDPOINT = 'https://idbuslad-express-alonapi.apps-5.websson.cloud/analytics/v1/events'
const PREFERENCE_KEY = 'menu-diario:anonymous-analytics-disabled'

export function createUsageAnalytics(browser, navigator, fetcher) {
  let opened = false
  let disabledInDocument = false

  const isAllowed = () => {
    if (!browser || !navigator || browser.location?.origin !== ORIGIN) return false
    if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true || disabledInDocument)
      return false
    try {
      return browser.localStorage.getItem(PREFERENCE_KEY) !== '1'
    } catch {
      return false
    }
  }

  return {
    isAllowed,
    setEnabled(enabled) {
      disabledInDocument = !enabled
      try {
        if (enabled) browser.localStorage.removeItem(PREFERENCE_KEY)
        else browser.localStorage.setItem(PREFERENCE_KEY, '1')
      } catch {
        disabledInDocument = true
      }
    },
    recordOpening() {
      if (opened) return
      opened = true
      if (!isAllowed()) return
      try {
        // Never send route, profile, menu, food, calendar, inputs or identifiers.
        void fetcher(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ game_slug: 'menudiario2', event: 'page_view' }),
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
          keepalive: true,
        }).catch(() => {})
      } catch {
        // Analytics must not affect login, offline mode, or the meal planner.
      }
    },
  }
}

export const usageAnalytics = createUsageAnalytics(
  typeof window === 'undefined' ? undefined : window,
  typeof navigator === 'undefined' ? undefined : navigator,
  typeof fetch === 'undefined' ? undefined : fetch.bind(globalThis),
)
