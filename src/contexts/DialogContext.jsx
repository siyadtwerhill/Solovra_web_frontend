import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertCircle, HelpCircle, X } from "lucide-react";
import ModalPortal from "../components/ModalPortal";

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);
  const queue = useRef([]);

  const open = useCallback((options) => new Promise((resolve) => {
    if (resolver.current) {
      queue.current.push({ options, resolve });
      return;
    }
    resolver.current = resolve;
    setDialog(options);
  }), []);
  const confirm = useCallback((message, options = {}) => open({
    type: "confirm", message, title: options.title ?? "Please confirm",
    confirmLabel: options.confirmLabel ?? "Continue", cancelLabel: options.cancelLabel ?? "Cancel",
    danger: options.danger ?? false,
  }), [open]);
  const alert = useCallback((message, options = {}) => open({
    type: "alert", message, title: options.title ?? "Notice", confirmLabel: options.confirmLabel ?? "OK",
  }), [open]);
  const prompt = useCallback((message, options = {}) => open({
    type: "prompt", message, title: options.title ?? "Enter a value",
    confirmLabel: options.confirmLabel ?? "Continue", cancelLabel: options.cancelLabel ?? "Cancel",
    placeholder: options.placeholder ?? "", defaultValue: options.defaultValue ?? "", required: options.required ?? false,
  }), [open]);

  const finish = useCallback((value) => {
    resolver.current?.(value);
    const next = queue.current.shift();
    resolver.current = next?.resolve ?? null;
    setDialog(next?.options ?? null);
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") finish(dialog.type === "alert" ? undefined : null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, finish]);

  return (
    <DialogContext.Provider value={{ confirm, alert, prompt }}>
      {children}
      {dialog && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-charcoal/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) finish(dialog.type === "alert" ? undefined : null); }}>
            <section role={dialog.type === "alert" ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby="universal-dialog-title" className="w-full max-w-md rounded-card border border-charcoal/10 bg-ivory p-5 text-charcoal shadow-2xl">
              <header className="flex items-start gap-3">
                <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${dialog.danger ? "bg-coral/10 text-coral" : "bg-olive/10 text-olive-dark"}`}>
                  {dialog.type === "confirm" ? <HelpCircle size={19} /> : <AlertCircle size={19} />}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 id="universal-dialog-title" className="font-display text-lg font-semibold">{dialog.title}</h2>
                  <p className="mt-1 whitespace-pre-line text-sm leading-6 text-charcoal/70">{dialog.message}</p>
                </div>
                <button type="button" aria-label="Close dialog" className="rounded-full p-1 text-charcoal/50 hover:bg-charcoal/5" onClick={() => finish(dialog.type === "alert" ? undefined : null)}><X size={18} /></button>
              </header>
              {dialog.type === "prompt" && (
                <form className="mt-4" onSubmit={(event) => { event.preventDefault(); const value = event.currentTarget.elements.namedItem("dialog-input").value; if (dialog.required && !value.trim()) return; finish(value); }}>
                  <input autoFocus name="dialog-input" className="field-input" placeholder={dialog.placeholder} defaultValue={dialog.defaultValue} />
                  <div className="mt-5 flex justify-end gap-2">
                    <button type="button" className="btn-secondary" onClick={() => finish(null)}>{dialog.cancelLabel}</button>
                    <button type="submit" className={dialog.danger ? "btn-danger" : "btn-primary"}>{dialog.confirmLabel}</button>
                  </div>
                </form>
              )}
              {dialog.type !== "prompt" && (
                <div className="mt-5 flex justify-end gap-2">
                  {dialog.type === "confirm" && <button type="button" className="btn-secondary" onClick={() => finish(false)}>{dialog.cancelLabel}</button>}
                  <button type="button" autoFocus className={dialog.danger ? "btn-danger" : "btn-primary"} onClick={() => finish(dialog.type === "alert" ? undefined : true)}>{dialog.confirmLabel}</button>
                </div>
              )}
            </section>
          </div>
        </ModalPortal>
      )}
    </DialogContext.Provider>
  );
}

// Shared hook is exported beside the provider so consumers can use one context module.
// eslint-disable-next-line react-refresh/only-export-components
export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error("useDialog must be used within DialogProvider");
  return context;
}
