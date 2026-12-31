/** What OG B0T tells the Boss, and only the Boss, when a reply went wrong (hidden-note.ts). */
export function HiddenNote({ note, onClose }: { note: string; onClose: () => void }) {
  return (
    <div
      role="status"
      className="mx-3 mb-2 max-h-40 overflow-y-auto rounded-xl border border-dashed border-amber-400/60 bg-card p-3 text-sm"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-bold text-amber-300">
          Hidden · only you can see this
        </span>
        <button type="button" onClick={onClose} className="min-h-11 px-2 text-xs underline">
          Close
        </button>
      </div>
      <p className="whitespace-pre-wrap break-words text-foreground">{note}</p>
    </div>
  );
}
