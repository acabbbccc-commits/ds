import { setTimeout as wait } from 'node:timers/promises';

export async function eventually(label, check, timeout = 10_000) {
  const deadline = Date.now() + timeout;
  do {
    const result = await check();
    if (result) return result;
    await wait(80);
  } while (Date.now() < deadline);
  throw new Error(`Timed out waiting for ${label}`);
}

export async function pageTarget(port, matching) {
  const address = `http://127.0.0.1:${port}/json/list`;
  return eventually('the DevTools page target', async () => {
    const response = await fetch(address, { signal: AbortSignal.timeout(2_000) }).catch(() => null);
    if (!response?.ok) return null;
    const targets = await response.json();
    const target = targets.find(entry => entry.webSocketDebuggerUrl && matching(entry));
    if (!target) return null;
    const webSocket = new URL(target.webSocketDebuggerUrl);
    // The forwarded endpoint can advertise the device-side hostname.
    webSocket.host = `127.0.0.1:${port}`;
    return { ...target, webSocket: webSocket.href };
  }, 40_000);
}

export async function connectDevTools(address) {
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error('Timed out connecting to DevTools'));
    }, 10_000);
    socket.addEventListener('open', () => {
      clearTimeout(timeout);
      resolve();
    }, { once: true });
    socket.addEventListener('error', () => {
      clearTimeout(timeout);
      reject(new Error(`Could not open the DevTools WebSocket at ${address}`));
    }, { once: true });
  });

  const pending = new Map();
  const errors = [];
  let sequence = 0;
  socket.addEventListener('message', message => {
    const data = JSON.parse(message.data);
    if (data.method === 'Runtime.exceptionThrown') {
      const failure = data.params.exceptionDetails;
      errors.push(failure.exception?.description ?? failure.text);
    }
    pending.get(data.id)?.(data);
  });
  socket.addEventListener('close', () => {
    for (const callback of pending.values()) {
      callback({ error: { message: 'DevTools connection closed' } });
    }
  });

  function send(method, params = {}) {
    if (socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error('DevTools socket is closed'));
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`DevTools command timed out: ${method}`));
      }, 15_000);
      pending.set(id, data => {
        clearTimeout(timeout);
        pending.delete(id);
        if (data.error) reject(new Error(`${method}: ${data.error.message}`));
        else resolve(data.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(fn, ...args) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${fn.toString()})(...${JSON.stringify(args)})`,
      returnByValue: true,
      awaitPromise: true
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    return result?.value;
  }

  return { send, evaluate, errors, close: () => socket.close() };
}
