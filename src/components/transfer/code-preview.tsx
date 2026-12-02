'use client';
import { useMemo } from 'react';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import json from 'highlight.js/lib/languages/json';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import bash from 'highlight.js/lib/languages/bash';
import type { Language } from '@/lib/contracts';
for (const [name, grammar] of Object.entries({
  javascript,
  typescript,
  json,
  html: xml,
  css,
  python,
  sql,
  bash,
}))
  hljs.registerLanguage(name, grammar);
export function CodePreview({ content, language }: { content: string; language: Language }) {
  const html = useMemo(() => {
    if (language === 'plaintext') return null;
    try {
      return hljs.highlight(content, { language, ignoreIllegals: true }).value;
    } catch {
      return null;
    }
  }, [content, language]);
  // Only highlight.js-generated escaped markup is used. Never render raw input HTML.
  return (
    <pre className="code-preview" tabIndex={0} aria-label="Code preview">
      {html === null ? <code>{content}</code> : <code dangerouslySetInnerHTML={{ __html: html }} />}
    </pre>
  );
}
