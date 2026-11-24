import type { CourtView } from "@/features/courts/court-view";

// Empty courts on the home page when there is no queue yet (read-only preview
// in the old look). The Courts tab uses court-mat.tsx.
function CourtPreview({ court }: { court: CourtView }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5">
        <span className="text-sm font-semibold text-slate-800">Court {court.courtNo}</span>
        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Available</span>
      </div>
      <div className="relative w-full bg-[#2d8a4e]" style={{ aspectRatio: "13.4 / 6.1", maxHeight: "176px" }}>
        <div className="absolute inset-1 border-2 border-white/90">
          <div className="absolute left-0 right-0 top-[7.5%] border-t border-white/70" />
          <div className="absolute left-0 right-0 bottom-[7.5%] border-b border-white/70" />
          <div className="absolute top-0 bottom-0 left-1/2 -translate-x-px border-l-2 border-dashed border-white/90" />
          <div className="absolute top-0 bottom-0 left-[35.2%] border-l border-white/70" />
          <div className="absolute top-0 bottom-0 right-[35.2%] border-r border-white/70" />
        </div>
      </div>
      <div className="border-t border-slate-100 bg-white px-4 py-3">
        <span className="text-xs text-slate-500">Ready for next match</span>
      </div>
    </div>
  );
}

export function CourtsPreview({ courts }: { courts: CourtView[] }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2">
        {courts.map((court) => (
          <CourtPreview key={court.courtNo} court={court} />
        ))}
      </div>
    </div>
  );
}
