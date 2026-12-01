import { NextRequest, NextResponse } from 'next/server'
import { SHOPPING_COOKIE, privateReportHeaders } from '@/lib/report-access'

export function POST(request: NextRequest) {
  const response = new NextResponse(null, { status: 204, headers: privateReportHeaders })
  response.cookies.set(SHOPPING_COOKIE, '1', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
    maxAge: 60 * 60 * 24 * 365,
  })
  return response
}
