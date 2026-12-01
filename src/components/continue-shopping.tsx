'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ContinueShoppingProps {
  onContinue: () => void
  reportId?: string
}

export function ContinueShopping({ onContinue, reportId }: ContinueShoppingProps) {
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => () => request.current?.abort(), [])

  const continueShopping = async () => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setFailed(false)
    try {
      const response = await fetch('/api/report-access/shopping', {
        method: 'POST',
        signal: controller.signal,
      })
      if (response.status !== 204) throw new Error('Shopper access unavailable')
      if (!controller.signal.aborted) onContinue()
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setPending(false)
      }
    }
  }

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button className="min-h-11" asChild>
          <Link href={reportId ? { pathname: '/deals/new', query: { report: reportId } } : '/deals/new'}>
            Share what I paid
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={continueShopping}
          aria-disabled={pending}
          aria-busy={pending}
        >
          {pending && <Loader2 aria-hidden="true" className="animate-spin" />}
          I’m just shopping
        </Button>
      </div>
      {pending && <p role="status" className="sr-only">Opening reports…</p>}
      {failed && <p role="alert" className="text-sm text-red-700">Couldn’t open the reports. Please try again.</p>}
    </div>
  )
}
