import { useEffect, useRef } from "react";

export default function ConfirmDialog({
    open,
    title = "Are you sure?",
    message,
    confirmLabel = "Yes, leave",
    cancelLabel = "Stay",
    onConfirm,
    onCancel,
}) {
    const stayRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        stayRef.current?.focus();
        const onKey = (e) => {
            if (e.key === "Escape") onCancel?.();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open, onCancel]);

    if (!open) return null;

    return (
        <div className="cd-overlay" onClick={onCancel}>
            <div
                className="cd-box"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="cd-title"
                aria-describedby="cd-msg"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="cd-icon" aria-hidden="true">!</div>
                <h2 id="cd-title" className="cd-title">{title}</h2>
                <p id="cd-msg" className="cd-msg">{message}</p>

                <div className="cd-actions">
                    <button
                        ref={stayRef}
                        type="button"
                        className="cd-stay"
                        onClick={onCancel}
                    >
                        {cancelLabel}
                    </button>
                    <button type="button" className="cd-leave" onClick={onConfirm}>
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}