import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getServerSession } from 'next-auth/next'
import { Navigation } from '@/components/navigation'
import { isAdminEmail } from '@/lib/admin'
import { authOptions } from '@/lib/auth'
import { engagementModules } from '@/lib/engagement-schema'
import { getEngagementReport } from '@/lib/engagement-store'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Engagement | CarDeals', robots: { index: false, follow: false } }

const periods = [1, 7, 28, 90]
const number = new Intl.NumberFormat('en-US')
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const tableClass = 'w-full text-sm text-left tabular-nums'
const cell = 'px-3 py-2.5'
const heading = 'border-b border-gray-200 bg-gray-50 text-xs font-medium text-gray-600'

function formatTime(ms: number) {
  if (ms > 0 && ms < 1000) return '<1s'
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
  return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`
}

function reportUrl(days: number, page?: string) {
  const query = new URLSearchParams({ days: String(days) })
  if (page) query.set('page', page)
  return `/admin/engagement?${query}`
}

function pageLabel(page: string) {
  return page === '/' ? 'Homepage' : page
}

export default async function EngagementPage({ searchParams }: {
  searchParams: Promise<{ days?: string; page?: string }>
}) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) redirect('/signin?callbackUrl=%2Fadmin%2Fengagement')
  if (!isAdminEmail(session.user.email)) notFound()

  const params = await searchParams
  const days = periods.includes(Number(params.days)) ? Number(params.days) : 28
  const page = typeof params.page === 'string' && Object.hasOwn(engagementModules, params.page) ? params.page : undefined
  const report = await getEngagementReport(days)
  const pages = report.pages.filter(row => !page || row.page === page)
  const modules = report.modules.filter(row => !page || row.page === page)
  const views = pages.reduce((sum, row) => sum + row.views, 0)
  const activeMs = pages.reduce((sum, row) => sum + row.totalMs, 0)
  const range = [report.startDate, report.endDate].map(day => date.format(new Date(day + 'T12:00:00Z')))
  const tableRow = 'border-b border-gray-100 last:border-0'
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <Navigation />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Engagement time</h1>
            <p className="mt-1 text-sm text-gray-600">{page ? pageLabel(page) : 'All pages'} · {range[0]}{days > 1 && ` – ${range[1]}`} · Pacific time</p>
          </div>
          <nav aria-label="Report period" className="flex flex-wrap gap-1">
            {periods.map(period => (
              <Link key={period} href={reportUrl(period, page)} prefetch={false}
                aria-current={period === days ? 'page' : undefined}
                className={`rounded-md px-3 py-2 text-sm font-medium ${period === days ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 hover:bg-gray-100'}`}>
                {period === 1 ? 'Today' : `${period} days`}
              </Link>
            ))}
          </nav>
        </header>
        {page && <Link className="text-sm text-blue-700 underline" prefetch={false} href={reportUrl(days)}>Show all pages</Link>}
        {views === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-white p-6">
            <h2 className="font-medium">No measured views in this period</h2>
            <p className="mt-1 text-sm text-gray-600">Times appear after a visitor opens a tracked page in a focused tab.</p>
          </div>
        ) : (<>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-y border-gray-200 py-5 sm:grid-cols-3">
            {[
              ['Average per page view', formatTime(activeMs / views)],
              ['Measured page views', number.format(views)],
              ['Total active time', formatTime(activeMs)],
            ].map(([label, value]) => (
              <div key={label}><dt className="text-xs text-gray-600">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd></div>
            ))}
          </dl>
          <section>
            <h2 className="mb-2 text-lg font-semibold">Pages</h2>
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
              <table className={tableClass}><thead className={heading}><tr>
                <th scope="col" className={cell}>Page</th><th scope="col" className={cell + ' text-right'}>Views</th>
                <th scope="col" className={cell + ' text-right'}>Avg. active time</th><th scope="col" className={cell + ' text-right'}>Total</th>
              </tr></thead><tbody>
                {pages.map(row => <tr key={row.page} className={tableRow}>
                  <th scope="row" className={cell + ' font-medium'}><Link href={reportUrl(days, row.page)} prefetch={false}
                    className="text-blue-700 underline underline-offset-2">{pageLabel(row.page)}</Link></th>
                  <td className={cell + ' text-right'}>{number.format(row.views)}</td><td className={cell + ' text-right'}>{formatTime(row.averageMs)}</td>
                  <td className={cell + ' text-right'}>{formatTime(row.totalMs)}</td>
                </tr>)}
              </tbody></table>
            </div>
          </section>
          {modules.length > 0 && <section>
            <h2 className="text-lg font-semibold">Page sections</h2>
            <p className="mb-2 text-sm text-gray-600">Each average uses only the views in which that section was visible. Two sections can be visible at the same time.</p>
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
              <table className={tableClass}><thead className={heading}><tr>
                <th scope="col" className={cell}>Section</th>{!page && <th scope="col" className={cell}>Page</th>}
                <th scope="col" className={cell + ' text-right'}>Views exposed</th><th scope="col" className={cell + ' text-right'}>Avg. visible time</th>
              </tr></thead><tbody>
                {modules.map(row => <tr key={row.page + ':' + row.module} className={tableRow}>
                  <th scope="row" className={cell + ' font-medium'}>{engagementModules[row.page]?.[row.module] ?? row.module}</th>
                  {!page && <td className={cell}>{pageLabel(row.page)}</td>}
                  <td className={cell + ' text-right'}>{number.format(row.exposures)}</td><td className={cell + ' text-right'}>{formatTime(row.averageMs)}</td>
                </tr>)}
              </tbody></table>
            </div>
          </section>}
        </>)}
      </main>
    </div>
  )
}
