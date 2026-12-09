type BackAction = () => void;

const stack: Array<{ id: number; onClose: BackAction }> = [];
let nextId = 1;

export function registerBackHandler(onClose: BackAction): () => void {
  const id = nextId++;
  stack.push({ id, onClose });
  return () => {
    const idx = stack.findIndex((entry) => entry.id === id);
    if (idx !== -1) {
      stack.splice(idx, 1);
    }
  };
}

export function consumeTopBackHandler(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.onClose();
  return true;
}
