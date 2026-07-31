export function Avatar({ initials, name }: { initials: string; name?: string }) {
  return (
    <span
      title={name}
      className="grid h-8 w-8 flex-none place-items-center rounded-full bg-surface-2 text-[11.5px] font-[550] text-muted"
    >
      {initials}
    </span>
  )
}
