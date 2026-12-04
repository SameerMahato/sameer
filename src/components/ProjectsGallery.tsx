import { useEffect, useState } from "react";
import { ArcGallery, type ArcItem } from "@/components/ui/arc-gallery";

/**
 * The home page's project gallery. It replaces the static cards only where it can actually run:
 * WebGL 2 available and motion allowed. Otherwise the cards stay.
 */
export default function ProjectsGallery({ items }: { items: ArcItem[] }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const supported =
      !matchMedia("(prefers-reduced-motion: reduce)").matches && !!document.createElement("canvas").getContext("webgl2");
    root.classList.toggle("has-gallery", supported);
    setReady(supported);

    // Phones can drop the graphics context (low memory, long background). Show the cards instead of a blank screen.
    const lost = (event: Event) => {
      if (!(event.target as Element).closest?.("[data-gallery]")) return;
      root.classList.remove("has-gallery");
      setReady(false);
    };
    document.addEventListener("webglcontextlost", lost, true);
    return () => document.removeEventListener("webglcontextlost", lost, true);
  }, []);

  // Something must exist on the page for "load when visible" to notice, hence the placeholder.
  if (!ready) return <div style={{ height: 1 }} />;
  return (
    <ArcGallery
      items={items}
      wheel="pin"
      below=".works__lede"
      className="h-full"
      accent="#f2f2f2"
      ink="rgba(242,242,242,0.66)"
      titleWeight={400}
      captionWeight={400}
      cursor={
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#d4f06d] text-[12px] font-semibold text-[#0c1212] shadow-[0_16px_36px_-12px_rgba(0,0,0,0.7)]">
          View
        </span>
      }
    />
  );
}
