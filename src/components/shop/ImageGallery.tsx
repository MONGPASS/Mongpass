'use client';

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { r2Url } from "@/lib/images/upload";

export function ImageGallery({ images, grid = false }: { images: string[]; grid?: boolean }) {
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!images.length) return null;
  function show(index: number, button: HTMLButtonElement) {
    opener.current = button;
    setSelected(index);
    dialog.current?.showModal();
    setOpen(true);
  }

  function step(offset: number) {
    setSelected(index => (index + offset + images.length) % images.length);
  }

  const buttonStyle = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:outline-white";
  return (
    <>
      <div className={grid ? "grid grid-cols-3 gap-1" : "flex overflow-x-auto hide-scroll px-5 pb-5 gap-3 snap-x snap-mandatory"}>
        {images.map((src, index) => (
          <button key={index} type="button" onClick={event => show(index, event.currentTarget)}
            aria-haspopup="dialog"
            className={`overflow-hidden bg-gray-100 cursor-zoom-in ${grid ? "aspect-square rounded-md" : "snap-start shrink-0 w-[160px] h-[220px] md:w-[240px] md:h-[320px] rounded-xl"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r2Url(src)} alt={`Дэлгүүрийн зураг ${index + 1}`} className="w-full h-full object-cover" />
          </button>
        ))}
      </div>
      <dialog ref={dialog} aria-label="Дэлгүүрийн зураг" onClose={() => { setOpen(false); opener.current?.focus({ preventScroll: true }); }}
        onKeyDown={event => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            step(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
        className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none bg-black/95 p-0 text-white backdrop:bg-black">
        {open && (
          <div className="flex h-full flex-col gap-2 p-3 sm:p-5">
            <div className="flex justify-end">
              <button type="button" className={buttonStyle} aria-label="Хаах" onClick={() => dialog.current?.close()}><X /></button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r2Url(images[selected])} alt={`Дэлгүүрийн зураг ${selected + 1}`}
              className="min-h-0 w-full flex-1 object-contain" />
            {images.length > 1 && (
              <div className="flex items-center justify-center gap-5 pb-2">
                <button type="button" className={buttonStyle} aria-label="Өмнөх зураг" onClick={() => step(-1)}><ChevronLeft /></button>
                <span aria-live="polite" className="text-sm tabular-nums">{selected + 1} / {images.length}</span>
                <button type="button" className={buttonStyle} aria-label="Дараах зураг" onClick={() => step(1)}><ChevronRight /></button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
