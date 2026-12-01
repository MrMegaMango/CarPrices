'use client'

import Link from 'next/link'
import { useSession, signIn, signOut } from 'next-auth/react'
import { isAdminEmail } from '@/lib/admin'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Car, Plus, User, LogOut, BarChart3 } from 'lucide-react'

export function Navigation() {
  const { data: session, status } = useSession()

  return (
    <nav data-engagement-module="navigation" className="border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-2 sm:px-4">
        <Link href="/" className="flex items-center min-[480px]:gap-2 font-bold text-xl">
          <Car className="h-6 w-6 text-blue-600" />
          <span className="sr-only min-[480px]:not-sr-only">CarDeals</span>
        </Link>

        <div className="flex items-center gap-0.5 sm:gap-6">
          <Link
            href="/deals"
            className="text-sm font-semibold text-blue-700 transition-colors hover:text-blue-800 px-1 py-1 sm:px-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Browse<span className="sr-only sm:not-sr-only"> Reports</span>
          </Link>
          <Link
            href="/statistics"
            className="flex h-8 items-center gap-1 rounded-md px-2 text-sm font-medium transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:px-0"
          >
            <BarChart3 className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only">Statistics</span>
          </Link>
          <Button asChild size="sm">
            <Link href="/deals/new">
              <Plus className="hidden h-4 w-4 sm:block" />
              Share Report
            </Link>
          </Button>

          {status === 'loading' ? (
            <div className="h-9 w-14 bg-gray-200 animate-pulse rounded sm:w-20" />
          ) : session ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="flex items-center space-x-2">
                  <User className="h-4 w-4" />
                  <span className="sr-only md:not-sr-only md:max-w-36 md:truncate">
                    {session.user?.name || session.user?.email || 'Account'}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href="/profile">Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/my-deals">My Deals</Link>
                </DropdownMenuItem>
                {isAdminEmail(session.user?.email) && <>
                  <DropdownMenuItem asChild>
                    <Link href="/admin/engagement" prefetch={false}>Engagement time</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/admin/backup">Admin Backup</Link>
                  </DropdownMenuItem>
                </>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()}>
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button variant="ghost" size="sm" className="px-1.5 sm:px-3" onClick={() => signIn()}>
              Sign In
            </Button>
          )}
        </div>
      </div>
    </nav>
  )
}
