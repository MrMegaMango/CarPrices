const navigation = { navigation: 'Site navigation' }

export const engagementModules: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '/': {
    ...navigation,
    intro: 'Introduction',
    features: 'How CarDeals works',
    statistics: 'Market statistics',
    footer: 'Footer',
  },
  '/deals': {
    ...navigation,
    filters: 'Report filters',
    results: 'Report results',
    preview: 'Free report preview',
    'unlock-cta': 'Unlock reports button',
    'unlock-dialog': 'Unlock reports dialog',
    empty: 'No reports',
    'load-error': 'Report loading error',
    more: 'Load more reports',
  },
  '/deals/new': {
    ...navigation,
    intro: 'Submission introduction',
    required: 'Required vehicle and pricing fields',
    'optional-toggle': 'Optional details toggle',
    optional: 'Expanded optional fields',
    submit: 'Submission controls',
  },
  '/deals/[id]': {
    report: 'Price report',
    locked: 'Locked report prompt',
    'more-reports': 'Browse more reports',
    unavailable: 'Report unavailable',
  },
  '/deals/[id]/edit': {
    ...navigation,
    edit: 'Edit report form',
  },
  '/statistics': {
    ...navigation,
    summary: 'Market summary',
    'deals-by-make': 'Deals by make',
    'prices-by-make': 'Average price by make',
    timeline: 'Deal timeline',
    'top-models': 'Top models',
    'prices-by-year': 'Average price by year',
    'quick-facts': 'Quick facts',
    'recent-reports': 'Recent reports',
  },
  '/contact': {
    ...navigation,
    intro: 'Contact introduction',
    form: 'Feedback form',
    information: 'Contact information',
    faq: 'Frequently asked questions',
    confirmation: 'Message confirmation',
    footer: 'Footer',
  },
  '/faq': {
    ...navigation,
    questions: 'Frequently asked questions',
  },
  '/privacy': {
    ...navigation,
    policy: 'Privacy policy',
  },
  '/terms': {
    ...navigation,
    terms: 'Terms of service',
  },
  '/signin': {
    ...navigation,
    'sign-in': 'Sign-in options',
  },
  '/my-deals': {
    ...navigation,
    'sign-in': 'Sign-in prompt',
    reports: 'My reports',
    empty: 'No reports yet',
    more: 'Load more reports',
  },
  '/profile': {
    ...navigation,
    account: 'Account details',
    'sign-in': 'Sign-in prompt',
  },
  '/admin/backup': {
    restricted: 'Access notice',
    export: 'Export backup',
    information: 'Backup information',
    strategy: 'Backup strategy',
    recommendations: 'Backup recommendations',
  },
}

/** Return only known route templates, so URLs, report IDs and query values stay local. */
export function engagementPage(pathname: string): string | null {
  if (!pathname.startsWith('/')) return null
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/'
  if (Object.prototype.hasOwnProperty.call(engagementModules, path)) return path
  if (/^\/deals\/[^/]+$/.test(path)) return '/deals/[id]'
  if (/^\/deals\/[^/]+\/edit$/.test(path)) return '/deals/[id]/edit'
  return null
}
