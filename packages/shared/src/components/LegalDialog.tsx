import { useState } from "react";
import { Modal } from "./Modal";
import { TERMS, TERMS_UPDATED } from "../services/legal";

/** The Terms of Use and privacy summary, in a scrollable dialog. */
export function LegalDialog({ onClose }: { onClose(): void }) {
  return (
    <Modal title="Terms of Use & Privacy" onClose={onClose} wide>
      <p className="text-xs text-ink-mute">Last updated {TERMS_UPDATED}</p>
      <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1 text-sm leading-relaxed">
        {TERMS.map((s) => (
          <section key={s.title}><h3 className="mb-1 font-medium text-lav-300">{s.title}</h3>{s.body.map((p) => <p key={p} className="mb-1.5 text-ink-soft">{p}</p>)}</section>
        ))}
      </div>
      <button type="button" onClick={onClose} className="w-full rounded-xl bg-lav-500 py-2.5 text-sm font-medium text-white">Close</button>
    </Modal>
  );
}

/** “I agree” checkbox with a link that opens the terms. */
export function TermsCheck({ checked, onChange }: { checked: boolean; onChange(v: boolean): void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <label className="flex items-start gap-3 text-sm text-ink-soft">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} required className="mt-0.5 h-5 w-5 shrink-0 accent-lav-500" />
        <span>I have read and agree to the <button type="button" onClick={() => setOpen(true)} className="font-medium text-lav-300 underline underline-offset-2">Terms of Use &amp; Privacy</button>.</span>
      </label>
      {open && <LegalDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Settings entry so anyone can re-read the terms. */
export function LegalLink() {
  const [open, setOpen] = useState(false);
  return (
    <section className="glass rounded-card p-5">
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center justify-between text-left text-sm font-medium text-lav-300">Terms of Use &amp; Privacy<span aria-hidden>›</span></button>
      {open && <LegalDialog onClose={() => setOpen(false)} />}
    </section>
  );
}
