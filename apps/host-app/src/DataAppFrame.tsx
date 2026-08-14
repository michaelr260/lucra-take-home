import { useEffect, useRef } from 'react';
import { DATA_APP_SRC, registerFrameWindow } from './dataAppClient';

/** Hidden iframe hosting the Data App. Zero-sized per the spec — no user ever sees it. */
export function DataAppFrame() {
  const ref = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const iframe = ref.current;
    if (!iframe) return;

    const handleLoad = () => {
      if (iframe.contentWindow) {
        registerFrameWindow(iframe.contentWindow);
      }
    };
    iframe.addEventListener('load', handleLoad);
    return () => iframe.removeEventListener('load', handleLoad);
  }, []);

  return <iframe ref={ref} src={DATA_APP_SRC} title="data-app" style={{ display: 'none' }} />;
}
