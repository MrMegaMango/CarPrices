'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, ArrowLeft, LockKeyhole } from 'lucide-react'
import { DealCard } from '@/components/deal-card'
import { Button } from '@/components/ui/button'
import type { CarDealWithRelations } from '@/types'

type ReportResult =
  | { id: string; status: 'ready'; deal: CarDealWithRelations }
  | { id: string; status: 'locked' | 'missing' | 'error' }

export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [result, setResult] = useState<ReportResult | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const fetchDeal = async () => {
      try {
        const response = await fetch('/api/deals/' + encodeURIComponent(id), {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (controller.signal.aborted) return
        if (response.status === 404) {
          setResult({ id, status: 'missing' })
          return
        }
        const data = await response.json()
        if (controller.signal.aborted) return
        if (response.status === 403 && data.code === 'REPORT_REQUIRED') {
          setResult({ id, status: 'locked' })
        } else if (response.ok) {
          setResult({ id, status: 'ready', deal: data })
        } else {
          setResult({ id, status: 'error' })
        }
      } catch {
        if (!controller.signal.aborted) setResult({ id, status: 'error' })
      }
    }
    void fetchDeal()
    return () => controller.abort()
  }, [id, attempt])

  if (result?.id !== id) {
    return (
      <main className="container mx-auto px-4 py-8">
        <div role="status" className="max-w-2xl mx-auto animate-pulse">
          <span className="sr-only">Loading price report</span>
          <div className="h-8 bg-gray-200 rounded w-1/4 mb-4" />
          <div className="h-64 bg-gray-200 rounded" />
        </div>
      </main>
    )
  }

  if (result.status === 'locked') {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <div data-engagement-module="locked" className="rounded-xl border bg-white p-6 sm:p-8">
          <LockKeyhole aria-hidden="true" className="mb-4 size-6 text-blue-700" />
          <h1 className="text-2xl font-bold text-gray-900">Share your price to see this report</h1>
          <p className="mt-2 text-gray-600">
            Submit your own car price to unlock every buyer’s report. You can submit as a guest.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button className="min-h-11" asChild>
              <Link href={{ pathname: '/deals/new', query: { report: id } }}>Share my price</Link>
            </Button>
            <Button className="min-h-11" variant="outline" asChild>
              <Link href="/deals">Browse the free preview</Link>
            </Button>
          </div>
        </div>
      </main>
    )
  }

  if (result.status !== 'ready') {
    const missing = result.status === 'missing'
    return (
      <main className="container mx-auto px-4 py-8">
        <div data-engagement-module="unavailable" className="max-w-2xl mx-auto text-center">
          <AlertCircle aria-hidden="true" className="size-16 text-gray-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-4">
            {missing ? 'Report not found' : 'We couldn’t load this report'}
          </h1>
          <div className="flex flex-wrap justify-center gap-2">
            {!missing && (
              <Button onClick={() => { setResult(null); setAttempt(value => value + 1) }}>Try again</Button>
            )}
            <Button variant="outline" asChild>
              <Link href="/deals"><ArrowLeft aria-hidden="true" />Browse reports</Link>
            </Button>
          </div>
        </div>
      </main>
    )
  }

  const { deal } = result
  return (
    <main className="container mx-auto px-4 py-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6">
          <Button variant="ghost" asChild className="mb-4">
            <Link href="/deals">
              <ArrowLeft aria-hidden="true" className="h-4 w-4 mr-2" />
              Back to deals
            </Link>
          </Button>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {deal.year} {deal.make.name} {deal.model.name}
          </h1>
          <p className="text-gray-600">Shared price report from our community</p>
        </div>
        <div data-engagement-module="report">
          <DealCard deal={deal} />
        </div>
        <div data-engagement-module="more-reports" className="mt-8 text-center">
          <p className="text-gray-600 mb-4">
            Find this helpful? Check out more car price reports from our community!
          </p>
          <Button asChild>
            <Link href="/deals">Browse More Reports</Link>
          </Button>
        </div>
      </div>
    </main>
  )
}
