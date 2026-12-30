"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Modal({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="student-modal" aria-label={label} onCancel={close}>
      {children}
    </dialog>
  );
}
