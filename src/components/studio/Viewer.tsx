"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play, Sparkles, X } from "lucide-react";
import css from "./viewer.module.css";

type Item = {
  id: string;
  kind: string;
  url: string;
  shop: string;
  title: string;
  photo: string;
  price: string;
  ends: number;
};
export default function Viewer({ initial }: { initial: Item[] }) {
  const [id, setId] = useState<string | null>(null),
    [paused, setPaused] = useState(false),
    [cutoff, setCutoff] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const items = initial.filter((i) => i.ends > cutoff),
    stories = items.filter((i) => i.kind === "story"),
    boosts = items.filter((i) => i.kind === "boost");
  const index = stories.findIndex((i) => i.id === id),
    item = stories[index],
    next = stories[index + 1]?.id;
  const nearest = Math.min(...items.map((i) => i.ends));
  useEffect(() => {
    if (!Number.isFinite(nearest)) return;
    const timer = setTimeout(() => setCutoff(Date.now()), Math.max(0, nearest - Date.now() + 50));
    return () => clearTimeout(timer);
  }, [nearest]);
  useEffect(() => {
    if (item) {
      if (!dialog.current?.open) dialog.current?.showModal();
    } else dialog.current?.close();
  }, [item]);
  function show(value?: string) {
    setId(value ?? null);
    setPaused(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  if (!items.length) return null;
  return (
    <section className={css.feed} aria-label="À la une">
      {!!stories.length && (
        <>
          <h2>Stories</h2>
          <div className={css.strip}>
            {stories.map((s) => (
              <button
                key={s.id}
                type="button"
                className={css.story}
                onClick={() => show(s.id)}
                aria-label={"Voir la story de " + s.shop + " · " + s.title}
              >
                <span>
                  <Image src={s.photo} alt="" unoptimized width={64} height={64} />
                </span>
                <b>{s.shop}</b>
              </button>
            ))}
          </div>
        </>
      )}
      {!!boosts.length && (
        <>
          <h2>
            <Sparkles size={17} />
            Mises en avant
          </h2>
          <div className={css.strip}>
            {boosts.map((b) => (
              <Link href={b.url} key={b.id} className={css.boost}>
                <Image src={b.photo} alt="" unoptimized width={68} height={76} />
                <div>
                  <small>Boost · {b.shop}</small>
                  <b>{b.title}</b>
                  <strong>{b.price}</strong>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
      <dialog
        aria-label="Story de la boutique"
        className={css.viewer}
        ref={dialog}
        onClose={() => setId(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" && index > 0) show(stories[index - 1].id);
          if (e.key === "ArrowRight") show(next);
        }}
      >
        {item && (
          <>
            <Image src={item.photo} alt={item.title} fill unoptimized style={{ objectFit: "contain" }} />
            <header>
              <div key={item.id} className={css.track}>
                <div
                  style={{ animationPlayState: paused ? "paused" : "running" }}
                  onAnimationEnd={() => show(next)}
                />
              </div>
              <strong>{item.shop}</strong>
              <small>
                {index + 1} / {stories.length}
              </small>
              <button
                type="button"
                aria-label={paused ? "Lire" : "Pause"}
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? <Play /> : <Pause />}
              </button>
              <button type="button" aria-label="Fermer" onClick={() => show()}>
                <X />
              </button>
            </header>
            <footer>
              <b>{item.title}</b>
              <p>{item.price}</p>
              <Link className={css.report} href={item.url+"#signaler"} onClick={()=>show()}>Signaler</Link>
              <div>
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label="Story précédente"
                  onClick={() => show(stories[index - 1].id)}
                >
                  <ChevronLeft />
                </button>
                <Link href={item.url} onClick={() => show()}>
                  Voir l’article
                </Link>
                <button
                  type="button"
                  aria-label={next ? "Story suivante" : "Terminer"}
                  onClick={() => show(next)}
                >
                  <ChevronRight />
                </button>
              </div>
            </footer>
          </>
        )}
      </dialog>
    </section>
  );
}
