'use client';

import { createCache, extractStyle, StyleProvider } from '@ant-design/cssinjs';
import { useServerInsertedHTML } from 'next/navigation';
import { useRef } from 'react';

/**
 * AntdRegistry injects antd's generated CSS into the SSR HTML stream so that
 * the CSS class names are identical on server and client — preventing hydration errors.
 * See: https://ant.design/docs/react/server-side-rendering
 */
export default function AntdRegistry({ children }) {
  const cache = useRef(createCache());

  useServerInsertedHTML(() => (
    <style
      id="antd"
      dangerouslySetInnerHTML={{ __html: extractStyle(cache.current, true) }}
    />
  ));

  return (
    <StyleProvider cache={cache.current}>
      {children}
    </StyleProvider>
  );
}
