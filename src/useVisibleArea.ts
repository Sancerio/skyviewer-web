import { useLayoutEffect } from "react";

// On a phone, the software keyboard can shrink the visual viewport without
// resizing dvh. Move only the open sheet; keep the optical canvas stable.
export function useVisibleArea() {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    function update() {
      if (!viewport) return;
      const keyboard =
        viewport.scale === 1 && viewport.height < innerHeight - 80;
      root.style.setProperty(
        "--sheet-top",
        keyboard ? viewport.offsetTop + "px" : "0px",
      );
      root.style.setProperty(
        "--sheet-height",
        keyboard ? viewport.height + "px" : "100dvh",
      );
      root.toggleAttribute("data-keyboard", keyboard);
    }
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      root.style.removeProperty("--sheet-height");
      root.style.removeProperty("--sheet-top");
      root.removeAttribute("data-keyboard");
    };
  }, []);
}
