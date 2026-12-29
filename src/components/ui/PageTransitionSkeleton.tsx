export function PageTransitionSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 w-52 rounded-xl bg-[#D9E6E6]" />
          <div className="h-3.5 w-72 rounded-full bg-[#E5EFEF]" />
        </div>
        <div className="hidden sm:flex items-center gap-2">
          <div className="h-10 w-28 rounded-xl bg-[#E1ECEC]" />
          <div className="h-10 w-36 rounded-xl bg-[#CFE2E1]" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[112px] rounded-[22px] clay-card p-4 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 rounded-full bg-[#E4EEEE]" />
              <div className="h-9 w-9 rounded-xl bg-[#E7F3F2]" />
            </div>
            <div className="h-7 w-24 rounded-lg bg-[#D7E6E6]" />
            <div className="h-2.5 w-28 rounded-full bg-[#ECF3F3]" />
          </div>
        ))}
      </div>

      <div className="rounded-[24px] clay-card p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-9 w-64 rounded-xl bg-[#EEF4F4]" />
          <div className="h-9 w-32 rounded-xl bg-[#EEF4F4]" />
        </div>
        <div className="space-y-2.5 pt-2">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="h-12 w-full rounded-2xl bg-[#F3F8F8]" />
          ))}
        </div>
      </div>
    </div>
  );
}
