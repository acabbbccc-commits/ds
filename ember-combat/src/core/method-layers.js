const targets = new WeakMap();

export function installMethodLayer(target, name, createImplementation) {
  let methods = targets.get(target);
  if (!methods) targets.set(target, methods = new Map());
  let record = methods.get(name);
  if (!record) {
    record = { descriptor: Object.getOwnPropertyDescriptor(target, name), base: target[name], head: null };
    methods.set(name, record);
  }
  const layer = { previous: record.head, active: true };
  function next(...args) {
    return (layer.previous?.dispatch || record.base).apply(this, args);
  }
  const implementation = createImplementation(next);
  layer.dispatch = function (...args) {
    return (layer.active ? implementation : next).apply(this, args);
  };
  record.head = layer;
  target[name] = layer.dispatch;
  return () => {
    if (!layer.active) return;
    layer.active = false;
    while (record.head && !record.head.active) record.head = record.head.previous;
    if (target[name] === layer.dispatch) {
      if (record.head) target[name] = record.head.dispatch;
      else if (record.descriptor) Object.defineProperty(target, name, record.descriptor);
      else delete target[name];
    }
    if (!record.head) methods.delete(name);
  };
}
