export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  duration: number;
}

let _toasts: ToastItem[] = [];
let _listeners: Array<(t: ToastItem[]) => void> = [];

function _notify() {
  _listeners.forEach((l) => l([..._toasts]));
}

export function subscribeToasts(cb: (t: ToastItem[]) => void): () => void {
  _listeners.push(cb);
  return () => {
    _listeners = _listeners.filter((l) => l !== cb);
  };
}

function _push(message: string, type: ToastType, duration = 3200): string {
  const id = `t${Date.now()}${Math.random().toString(36).slice(2, 5)}`;
  _toasts = [..._toasts, { id, message, type, duration }];
  _notify();
  setTimeout(() => {
    _toasts = _toasts.filter((t) => t.id !== id);
    _notify();
  }, duration);
  return id;
}

export const toast = {
  success: (msg: string, duration?: number) => _push(msg, "success", duration),
  error:   (msg: string, duration?: number) => _push(msg, "error",   duration),
  warning: (msg: string, duration?: number) => _push(msg, "warning", duration),
  info:    (msg: string, duration?: number) => _push(msg, "info",    duration),
};
