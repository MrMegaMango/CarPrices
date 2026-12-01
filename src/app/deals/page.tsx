'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, Loader2 } from 'lucide-react'
import { ContinueShopping } from '@/components/continue-shopping'
import { Navigation } from '@/components/navigation'
import { DealFilters } from '@/components/deal-filters'
import { DealCard } from '@/components/deal-card'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader,
  DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import type { CarDealWithRelations, CarMake, CarModel } from '@/types'

interface DealsResponse {
  deals: CarDealWithRelations[]
  access: { canBrowseAll: boolean; previewLimit: number }
  pagination: { page: number; limit: number; total: number; pages: number }
}

const LIMIT = 20

function LoadingReports() {
  return (
    <div role="status" className="flex items-center justify-center py-16">
      <Loader2 aria-hidden="true" className="size-6 animate-spin" />
      <span className="sr-only">Loading price reports</span>
    </div>
  )
}

async function fetchFilterOptions<T>(url: string, signal: AbortSignal): Promise<T[]> {
  const response = await fetch(url, { signal })
  if (!response.ok) return []
  const data = await response.json()
  return Array.isArray(data) ? data : []
}

function BrowseReports() {
  const router = useRouter()
  const query = useSearchParams().toString()
  const [result, setResult] = useState<DealsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [requestedPage, setRequestedPage] = useState(1)
  const activeRequest = useRef<AbortController | null>(null)
  const [makes, setMakes] = useState<CarMake[]>([])
  const [models, setModels] = useState<CarModel[]>([])
  const [locations, setLocations] = useState<string[]>([])
  const [filterVersion, setFilterVersion] = useState(0)
  const restoreFiltersAt = useRef<string | null>(null)
  const canBrowseAll = result?.access.canBrowseAll
  const reportCount = useRef<HTMLParagraphElement>(null)
  const focusAfterContinue = useRef(false)

  const fetchDeals = useCallback(async (page: number) => {
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    setRequestedPage(page)
    setLoading(true)
    setError(false)
    try {
      const params = new URLSearchParams(query)
      params.set('page', String(page))
      params.set('limit', String(LIMIT))
      const response = await fetch('/api/deals?' + params, {
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('Unable to load price reports')
      const data: DealsResponse = await response.json()
      if (controller.signal.aborted) return
      setResult(previous => {
        if (page > 1 && data.access.canBrowseAll && previous) {
          return { ...data, deals: [...previous.deals, ...data.deals] }
        }
        return data
      })
    } catch {
      if (!controller.signal.aborted) setError(true)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [query])

  useEffect(() => {
    void fetchDeals(1)
    return () => activeRequest.current?.abort()
  }, [fetchDeals])

  useEffect(() => {
    if (!canBrowseAll) return
    const controller = new AbortController()
    const { signal } = controller
    const loadOptions = async () => {
      const options = await Promise.allSettled([
        fetchFilterOptions<CarMake>('/api/makes', signal),
        fetchFilterOptions<CarModel>('/api/models', signal),
        fetchFilterOptions<string>('/api/locations', signal),
      ] as const)
      if (signal.aborted) return
      if (options[0].status === 'fulfilled') setMakes(options[0].value)
      if (options[1].status === 'fulfilled') setModels(options[1].value)
      if (options[2].status === 'fulfilled') setLocations(options[2].value)
    }
    void loadOptions()
    return () => controller.abort()
  }, [canBrowseAll])

  useEffect(() => {
    const restoreFilters = () => { restoreFiltersAt.current = new URLSearchParams(window.location.search).toString() }
    window.addEventListener('popstate', restoreFilters)
    return () => window.removeEventListener('popstate', restoreFilters)
  }, [])

  useEffect(() => {
    if (query === restoreFiltersAt.current) {
      restoreFiltersAt.current = null
      setFilterVersion(version => version + 1)
    }
  }, [query])

  useEffect(() => {
    if (focusAfterContinue.current && !loading && canBrowseAll) {
      reportCount.current?.focus()
      focusAfterContinue.current = false
    }
  }, [canBrowseAll, loading])

  const resetFilters = () => {
    restoreFiltersAt.current = ''
    router.replace('/deals', { scroll: false })
  }

  const waitingForFirstPage = loading && requestedPage === 1
  const { deals = [], pagination } = result ?? {}

  return (
    <div className="space-y-6">
      {canBrowseAll && (
        <DealFilters
          key={filterVersion}
          makes={makes}
          models={models}
          locations={locations}
        />
      )}

      {error && (
        <div data-engagement-module="load-error" role="alert" className="flex flex-wrap items-center justify-center gap-3 py-4">
          <p>We couldn’t load these price reports.</p>
          <Button variant="outline" onClick={() => fetchDeals(requestedPage)}>Try again</Button>
        </div>
      )}

      {waitingForFirstPage && <LoadingReports />}

      {pagination && !waitingForFirstPage && !(error && requestedPage === 1) && (
        <>
          <p ref={reportCount} tabIndex={-1} className="text-sm text-gray-600" aria-live="polite">
            {canBrowseAll
              ? pagination.total + (pagination.total === 1 ? ' price report found' : ' price reports found')
              : 'Free preview · ' + deals.length + ' of ' + pagination.total + ' reports'}
          </p>

          {deals.length > 0 ? (
            <div data-engagement-module={canBrowseAll ? 'results' : 'preview'} className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {deals.map(deal => <DealCard key={deal.id} deal={deal} />)}
            </div>
          ) : (
            <div data-engagement-module="empty" className="py-6 text-center">
              <p className="mb-3 text-gray-600">
                {canBrowseAll && query ? 'No reports match your filters.' : 'No price reports yet.'}
              </p>
              {canBrowseAll && query && <Button variant="outline" onClick={resetFilters}>Clear filters</Button>}
              {!canBrowseAll && <Button asChild><Link href="/deals/new">Share the first price report</Link></Button>}
            </div>
          )}

          {!canBrowseAll && deals.length > 0 && (
            <div data-engagement-module="unlock-cta" className="flex justify-center pb-4">
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="lg" className="min-h-11">
                    {pagination.total > deals.length ? 'See all ' + pagination.total + ' reports' : 'Browse and filter reports'}
                    <ArrowRight aria-hidden="true" />
                  </Button>
                </DialogTrigger>
                <DialogContent data-engagement-module="unlock-dialog" className="w-[calc(100%-2rem)] max-w-md rounded-xl">
                  <DialogHeader className="pr-4 text-left">
                    <DialogTitle className="text-xl">Do you know what you paid?</DialogTitle>
                    <DialogDescription className="text-base">
                      Share what you paid to help other buyers, or keep browsing for free.
                    </DialogDescription>
                  </DialogHeader>
                  <ContinueShopping onContinue={() => {
                    focusAfterContinue.current = true
                    void fetchDeals(1)
                  }} />
                </DialogContent>
              </Dialog>
            </div>
          )}

          {canBrowseAll && pagination.page < pagination.pages && !error && (
            <div data-engagement-module="more" className="text-center pt-4">
              <Button variant="outline" onClick={() => fetchDeals(pagination.page + 1)} disabled={loading}>
                {loading ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function DealsPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      <main className="container mx-auto px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold text-gray-900">Car Price Reports</h1>
        <Suspense fallback={<LoadingReports />}>
          <BrowseReports />
        </Suspense>
      </main>
    </div>
  )
}
