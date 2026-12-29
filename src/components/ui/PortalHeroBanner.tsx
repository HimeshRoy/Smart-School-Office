"use client";

import Image from "next/image";

export function PortalHeroBanner({
  imageSrc,
  imageAlt,
  eyebrow,
  title,
  subtitle,
  leading,
  actions,
  className = "",
}: {
  imageSrc: string;
  imageAlt: string;
  eyebrow: string;
  title: string;
  subtitle: React.ReactNode;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`relative overflow-hidden rounded-[24px] bg-[#013A39] text-white p-5 sm:p-7 shadow-[0_18px_36px_-14px_rgba(1,56,55,0.42)] ring-1 ring-black/8 ${className}`}
    >
      <Image
        src={imageSrc}
        alt={imageAlt}
        fill
        priority
        quality={88}
        sizes="(max-width: 1024px) 100vw, 75vw"
        className="object-cover object-right sm:object-center"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-r from-[#013635]/95 via-[#014A48]/78 to-[#013635]/18"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-[#012E2D]/45 via-transparent to-transparent sm:hidden"
      />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-5 min-h-[156px]">
        <div className="flex flex-col justify-between gap-4 max-w-[520px] min-w-0">
          <div className="flex items-start gap-3.5 min-w-0">
            {leading}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C6EAE8] truncate">
                {eyebrow}
              </p>
              <h2 className="text-xl sm:text-[26px] font-extrabold tracking-tight text-white mt-1 leading-tight">
                {title}
              </h2>
              <div className="text-xs sm:text-sm text-white/90 mt-1.5 leading-relaxed">
                {subtitle}
              </div>
            </div>
          </div>

          {actions && (
            <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
          )}
        </div>
      </div>
    </section>
  );
}
