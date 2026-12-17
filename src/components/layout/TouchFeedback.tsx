"use client";

import { useEffect } from "react";

// Paint at contact, even on WebViews that postpone :active while detecting a scroll.
// The browser still owns the click, including long press, cancellation and keyboard activation.
export default function TouchFeedback() {
  useEffect(() => {
    let pressed: HTMLElement | null = null;
    let x = 0,
      y = 0;
    function clear() {
      pressed?.removeAttribute("data-pressed");
      pressed = null;
    }
    function down(event: PointerEvent) {
      clear();
      if (!event.isPrimary || event.pointerType === "mouse" || !(event.target instanceof Element)) return;
      const target = event.target.closest<HTMLElement>(
        'button:enabled,a[href],summary,label,[role="button"]',
      );
      if (!target || target.matches('[aria-disabled="true"]')) return;
      x = event.clientX;
      y = event.clientY;
      pressed = target;
      target.dataset.pressed = "true";
    }
    function move(event: PointerEvent) {
      if (pressed && (Math.abs(x - event.clientX) > 8 || Math.abs(y - event.clientY) > 8)) clear();
    }
    const controller = new AbortController();
    const options = { passive: true, capture: true, signal: controller.signal };
    window.addEventListener("pointerdown", down, options);
    window.addEventListener("pointermove", move, options);
    for (const name of ["pointerup", "pointercancel", "blur", "pagehide"]) {
      window.addEventListener(name, clear, options);
    }
    return () => {
      clear();
      controller.abort();
    };
  }, []);
  return null;
}
