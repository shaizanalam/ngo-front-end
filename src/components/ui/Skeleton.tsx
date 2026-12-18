import { motion } from "motion/react"
import { cn } from "@/lib/utils"

interface SkeletonProps {
  className?: string
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden rounded-lg bg-[var(--rose)]/75",
        className
      )}
    >
      <motion.div
        initial={{ x: "-100%" }}
        animate={{ x: "100%" }}
        transition={{
          repeat: Infinity,
          duration: 1.35,
          ease: "easeInOut",
        }}
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(255,252,251,0.75) 50%, transparent 100%)",
        }}
      />
    </div>
  )
}

export function StatsSkeletonGrid() {
  return (
    <div
      className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      aria-label="Loading platform impact statistics"
      role="status"
    >
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="rp-card space-y-3">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-9 w-20" />
        </div>
      ))}
    </div>
  )
}

export function FeedSkeletonCard() {
  return (
    <div
      className="rounded-[20px] bg-[var(--paper-deep)] border border-[var(--border)] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
      aria-label="Loading live rescue feed"
      role="status"
    >
      <div className="lg:col-span-7 space-y-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <div className="lg:col-span-5 flex lg:justify-end">
        <Skeleton className="h-11 w-48 rounded-full" />
      </div>
    </div>
  )
}
