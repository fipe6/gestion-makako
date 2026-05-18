export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  variant?: "danger" | "warning" | "default";
}

type ConfirmState = ConfirmOptions & {
  resolve: (confirmed: boolean) => void;
};

let _state: ConfirmState | null = null;
let _listeners: Array<(s: ConfirmState | null) => void> = [];

function _notify() {
  _listeners.forEach((l) => l(_state));
}

export function subscribeConfirm(cb: (s: ConfirmState | null) => void): () => void {
  _listeners.push(cb);
  return () => {
    _listeners = _listeners.filter((l) => l !== cb);
  };
}

export function resolveConfirm(confirmed: boolean): void {
  if (_state) {
    _state.resolve(confirmed);
    _state = null;
    _notify();
  }
}

export function confirmDialog(options: ConfirmOptions | string): Promise<boolean> {
  const opts: ConfirmOptions = typeof options === "string" ? { message: options } : options;
  return new Promise<boolean>((resolve) => {
    _state = { ...opts, resolve };
    _notify();
  });
}
