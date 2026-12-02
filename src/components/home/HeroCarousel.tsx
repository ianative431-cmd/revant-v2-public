"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type HeroSlide = {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  image: string | null;
};

const AUTOPLAY_INTERVAL = 6500;

export default function HeroCarousel({ slides }: { slides: readonly HeroSlide[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const shouldPause = isHovered || hasFocus;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (reducedMotion !== false || shouldPause || slides.length < 2) return;
    const timer = window.setInterval(() => setActiveIndex((current) => (current + 1) % slides.length), AUTOPLAY_INTERVAL);
    return () => window.clearInterval(timer);
  }, [reducedMotion, shouldPause, slides.length]);

  if (slides.length === 0) return null;
  const activeSlide = slides[activeIndex] ?? slides[0];
  if (!activeSlide) return null;
  const slideBackground = activeSlide.id === "orange"
    ? "bg-gradient-to-br from-[#F46A18] via-[#E85D12] to-[#8F3518]"
    : activeSlide.id === "local"
      ? "bg-gradient-to-br from-[#182D2A] via-[#263F50] to-[#111111]"
      : "bg-gradient-to-br from-[#25201C] via-[#30251F] to-[#111111]";

  return (
    <section
      className={`relative mx-3 mt-3 min-h-[230px] overflow-hidden rounded-[24px] border border-white/10 text-white shadow-none sm:mx-5 sm:min-h-[300px] ${slideBackground}`}
      role="region"
      aria-roledescription="carrousel"
      aria-label="À la une"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setHasFocus(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHasFocus(false);
      }}
    >
      <div className="absolute inset-0" aria-hidden="true">
        {slides.map((slide, index) => (
          <div key={slide.id} className={`absolute inset-0 bg-cover bg-center transition-opacity duration-700 ${index === activeIndex ? "opacity-100" : "opacity-0"}`} style={slide.image ? { backgroundImage: `url("${slide.image}")` } : undefined} />
        ))}
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/10" aria-hidden="true" />
      <div className="relative z-10 flex min-h-[230px] items-center px-5 py-7 sm:min-h-[300px] sm:px-10">
        <div key={activeSlide.id} role="group" aria-roledescription="diapositive" aria-label={`Diapositive ${activeIndex + 1} sur ${slides.length}`} aria-live="off" className="revant-hero-copy max-w-lg">
          <p className="mb-2 text-[10px] font-semibold leading-relaxed tracking-[0.14em] text-white/75 sm:mb-3 sm:text-xs">{activeSlide.eyebrow}</p>
          <h1 className="mb-3 max-w-[17ch] text-[clamp(25px,7vw,36px)] font-extrabold leading-[1.08] tracking-tight sm:mb-4 sm:text-5xl">{activeSlide.title}</h1>
          <p className="mb-5 max-w-sm text-sm leading-relaxed text-white/85 sm:mb-6 sm:text-base">{activeSlide.description}</p>
          <Link href={activeSlide.ctaHref} className="inline-flex items-center gap-3 rounded-xl bg-[#FF6A00] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#F46A18] sm:px-6 sm:py-3.5">
            {activeSlide.ctaLabel} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      {slides.length > 1 && (
        <div className="absolute bottom-1 left-1/2 z-20 flex -translate-x-1/2 items-center" role="group" aria-label="Choisir une bannière">
          {slides.map((slide, index) => {
            const isActive = index === activeIndex;
            return (
              <button key={slide.id} type="button" aria-label={`Afficher la bannière ${index + 1} : ${slide.title}`} aria-pressed={isActive} onClick={() => setActiveIndex(index)} className="flex h-9 w-9 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                <span className={`h-2.5 rounded-full transition-all duration-300 ${isActive ? "w-6 bg-[#FF914D]" : "w-2.5 border border-white/90 bg-white/35"}`} />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
