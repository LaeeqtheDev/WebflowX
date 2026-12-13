"use client"

import { useEffect } from "react"
import Link from "next/link"
import { ArrowRight, DoorClosed, Loader } from "lucide-react"
import { useQuery } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { forgetLocation } from "@/lib/last-location"

/**
 * Shown when someone opens a workspace they are not in: a stale link, a workspace they left or were
 * removed from, or another account's last page in the same browser. Without this the shell rendered
 * anyway and every panel failed on its own, which read as the app being broken.
 */
export const WorkspaceNoAccess = ({ workspaceId }: { workspaceId: string }) => {
    const mine = useQuery(api.workspaces.get, {})

    // The remembered page points somewhere this account can't open, so stop it being used again.
    useEffect(() => { forgetLocation() }, [])

    const first = mine?.[0]
    return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-cream-soft px-6 text-center">
            <span aria-hidden className="flex size-14 items-center justify-center rounded-2xl bg-brand/12 text-brand">
                <DoorClosed className="size-7" />
            </span>
            <div className="max-w-sm">
                <h1 className="text-lg font-semibold tracking-tight text-ink">You&apos;re not in this workspace</h1>
                <p className="mt-2 text-sm leading-relaxed text-ink/75">
                    It may have been deleted, or you may have left it or been removed. Ask someone in the team for an invite link if you should be here.
                </p>
            </div>
            {mine === undefined ? (
                <Loader aria-label="Loading your workspaces" className="size-5 animate-spin text-brand" />
            ) : first ? (
                <Link href={`/dashboard/workspace/${first._id}`} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-hover">
                    Go to {first.name} <ArrowRight aria-hidden className="size-4" />
                </Link>
            ) : (
                <Link href="/dashboard?fresh=1" className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-hover">
                    Create your workspace <ArrowRight aria-hidden className="size-4" />
                </Link>
            )}
            {mine && mine.length > 1 && (
                <Link href="/dashboard?fresh=1" className="text-sm font-medium text-ink/70 underline-offset-4 hover:underline">
                    See all your workspaces
                </Link>
            )}
        </div>
    )
}
