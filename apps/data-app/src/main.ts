import { handleRequest, isTrustedOrigin } from './handler';

const ALLOWED_ORIGIN = import.meta.env.VITE_HOST_APP_ORIGIN ?? 'http://localhost:5173';

window.addEventListener('message', (event: MessageEvent) => {
  if (!isTrustedOrigin(event.origin, ALLOWED_ORIGIN)) {
    return;
  }

  const source = event.source;
  if (!source) {
    return;
  }

  void handleRequest(event.data).then((response) => {
    if (response) {
      // Reply straight to the requesting window on its own origin — never `*`.
      (source as Window).postMessage(response, event.origin);
    }
  });
});
