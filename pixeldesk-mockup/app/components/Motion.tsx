"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Adds `is-scrolled` once the page moves, so the sticky header turns to glass. */
export function ScrollHeader({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={"pd-header" + (scrolled ? " is-scrolled" : "")} style={style}>
      {children}
    </header>
  );
}

/** Fades its children up when they scroll into view. Content stays visible without JS. */
export function Reveal({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={"pd-reveal" + (inView ? " is-in" : "")} style={style}>
      {children}
    </div>
  );
}
