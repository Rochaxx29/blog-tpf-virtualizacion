import { cn } from "../../lib/utils"

export function Badge({ className, ...props }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border bg-background px-2 py-0.5 font-mono text-[0.7rem] uppercase tracking-[0.12em] text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}
