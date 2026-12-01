import { sql } from '@/lib/db'

export type EngagementSnapshot = {
  viewId: string
  page: string
  activeMs: number
  modules: Record<string, number>
}

export type EngagementReport = {
  timeZone: 'America/Los_Angeles'
  startDate: string
  endDate: string
  pages: { page: string; views: number; totalMs: number; averageMs: number }[]
  modules: { page: string; module: string; exposures: number; totalMs: number; averageMs: number }[]
}

let schemaReady: Promise<void> | undefined

function ensureEngagementTable() {
  // Serialize concurrent first requests across serverless instances.
  schemaReady ??= sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext('carprices.page_engagement_views'))`,
    sql`
      create table if not exists page_engagement_views (
        view_id uuid primary key,
        page text not null,
        first_received_at timestamptz not null default now(),
        active_ms integer not null check (active_ms between 0 and 86400000),
        modules jsonb not null check (jsonb_typeof(modules) = 'object')
      )
    `,
    sql`create index if not exists page_engagement_views_date_idx on page_engagement_views (first_received_at)`,
  ]).then(() => undefined).catch((error: unknown) => {
    schemaReady = undefined
    throw error
  })
  return schemaReady
}

export async function storeEngagement({ viewId, page, activeMs, modules }: EngagementSnapshot) {
  await ensureEngagementTable()
  // Each checkpoint carries cumulative times. Merge maxima under the row lock so queued
  // beacons, duplicate deliveries, and concurrent updates all converge to the same values.
  await sql`
    insert into page_engagement_views as previous (view_id, page, active_ms, modules)
    values (${viewId}::uuid, ${page}, ${activeMs}, ${JSON.stringify(modules)}::jsonb)
    on conflict (view_id) do update set
      active_ms = greatest(previous.active_ms, excluded.active_ms),
      modules = coalesce((
        select jsonb_object_agg(name, greatest(
          (previous.modules ->> name)::integer, (excluded.modules ->> name)::integer
        ))
        from jsonb_object_keys(previous.modules || excluded.modules) as names(name)
      ), '{}'::jsonb)
    where previous.page = excluded.page
  `
}

export async function getEngagementReport(days: number): Promise<EngagementReport> {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new RangeError('Invalid reporting window')
  await ensureEngagementTable()
  // Assign the full view to its first receipt date, including later updates to that view.
  // A module key means it was exposed, even when the recorded time rounds to zero.
  const [report] = await sql`
    with today as (
      select (current_timestamp at time zone 'America/Los_Angeles')::date as end_day
    ), period as (
      select end_day - ${days - 1}::integer as start_day, end_day from today
    ), cohort as (
      select v.page, v.active_ms, v.modules
      from page_engagement_views v cross join period p
      where v.first_received_at >= (p.start_day::timestamp at time zone 'America/Los_Angeles')
        and v.first_received_at < ((p.end_day + 1)::timestamp at time zone 'America/Los_Angeles')
    ), page_totals as (
      select page, count(*) as views, sum(active_ms) as "totalMs", round(avg(active_ms)) as "averageMs"
      from cohort group by page
    ), module_totals as (
      select page, exposure.key as module, count(*) as exposures,
             sum(exposure.value::integer) as "totalMs", round(avg(exposure.value::integer)) as "averageMs"
      from cohort cross join lateral jsonb_each_text(modules) as exposure
      group by page, exposure.key
    )
    select 'America/Los_Angeles' as "timeZone", start_day::text as "startDate", end_day::text as "endDate",
           coalesce((select jsonb_agg(to_jsonb(p) order by p.page) from page_totals p), '[]'::jsonb) as pages,
           coalesce((select jsonb_agg(to_jsonb(m) order by m.page, m.module) from module_totals m), '[]'::jsonb) as modules
    from period
  ` as EngagementReport[]
  return report
}
