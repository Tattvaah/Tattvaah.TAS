export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 font-semibold tracking-tight">
      <span className="relative grid h-5 w-5 place-items-center rounded-[6px] bg-gradient-to-br from-pine to-pine-700">
        <span className="absolute right-1.5 top-1.5 h-[5px] w-[5px] rounded-full bg-gold opacity-90" />
      </span>
      {compact ? (
        <span className="text-[15px]">One&nbsp;Role</span>
      ) : (
        <span className="text-[15px]">
          Tattvaah <span className="ml-0.5 text-[11px] font-[450] text-faint">One&nbsp;Role</span>
        </span>
      )}
    </div>
  )
}
