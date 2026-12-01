import { getServerSession } from 'next-auth/next'
import type { Session } from 'next-auth'
import type { NextRequest } from 'next/server'
import { authOptions } from '@/lib/auth'
import { sql } from '@/lib/db'

export const PREVIEW_LIMIT = 3
export const GUEST_COOKIE = 'cd_anon_id'
export const SHOPPING_COOKIE = 'cd_shopping'
export const privateReportHeaders = { 'Cache-Control': 'private, no-store' }

export function getGuestId(request: NextRequest) {
  const value = request.cookies.get(GUEST_COOKIE)?.value
  return value && /^[0-9a-f]{32}$/.test(value) ? value : null
}

export async function getReportAccess(request: NextRequest) {
  const session = await getServerSession(authOptions) as Session | null
  const accountId = session?.user?.id
  const userId = accountId && accountId !== 'guest' ? accountId : null
  if (request.cookies.get(SHOPPING_COOKIE)?.value === '1') {
    return { userId, canBrowseAll: true }
  }

  const guestId = getGuestId(request)
  if (!userId && !guestId) return { userId, canBrowseAll: false }

  const [row] = await sql`
    select exists (
      select 1 from car_deals d
      where d."isPublic" and (
        d."userId" = ${userId}
        or (d."userId" = 'guest' and to_jsonb(d)->>'guestId' = ${guestId})
      )
    ) as contributed
  ` as Array<{ contributed: boolean }>
  return { userId, canBrowseAll: row.contributed }
}

// Shared by the list and permalink so both expose the same report fields and relations.
// Guest attribution belongs to the server and must never accompany a public price report.
export const publicReport = `
  (to_jsonb(d) - 'guestId' - 'guestIpHash') || jsonb_build_object(
    'make', jsonb_build_object('id', ma.id, 'name', ma.name),
    'model', jsonb_build_object('id', mo.id, 'name', mo.name),
    'user', jsonb_build_object('id', u.id, 'name', u.name, 'email', u.email)
  )
`

export const reportJoins = `
  from car_deals d
  join car_makes ma on ma.id = d."makeId"
  join car_models mo on mo.id = d."modelId"
  left join users u on u.id = d."userId"
`
