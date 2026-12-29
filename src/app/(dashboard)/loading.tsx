export default function DashboardLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-36 sm:h-40 rounded-[26px] bg-gradient-to-r from-[#01504E]/15 via-[#016563]/10 to-[#E7F3F2]" />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[116px] rounded-[22px] bg-white p-5 surface-card flex items-center justify-between"
          >
            <div className="space-y-2.5 flex-1">
              <div className="h-3 w-24 rounded-full bg-[#E5EEEE]" />
              <div className="h-7 w-28 rounded-lg bg-[#D9E7E7]" />
              <div className="h-2.5 w-32 rounded-full bg-[#EDF3F3]" />
            </div>
            <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] shrink-0" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 h-[340px] rounded-[22px] bg-white p-6 surface-card space-y-4">
          <div className="h-4 w-44 rounded-full bg-[#DCE9E9]" />
          <div className="h-[250px] rounded-2xl bg-[#F3F7F7]" />
        </div>
        <div className="xl:col-span-4 h-[340px] rounded-[22px] bg-white p-6 surface-card space-y-3">
          <div className="h-4 w-36 rounded-full bg-[#DCE9E9]" />
          {[0, 1, 2, 3].map((r) => (
            <div key={r} className="h-14 rounded-2xl bg-[#F4F8F8]" />
          ))}
        </div>
      </div>
    </div>
  );
}
