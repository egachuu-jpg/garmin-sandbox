import { memo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

// Dark, mobile-friendly markdown styling for coach replies (tables, lists,
// headings, bold). Styled per-element so we don't depend on a Tailwind plugin.
const components: Components = {
  p: ({ children }) => <p className="my-2.5 first:mt-0 last:mb-0">{children}</p>,
  h1: ({ children }) => <h1 className="mb-1.5 mt-5 text-[17px] font-semibold text-fg first:mt-0">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-1.5 mt-5 text-[17px] font-semibold text-fg first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1 mt-4 text-[15px] font-semibold text-fg first:mt-0">{children}</h3>,
  strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  ul: ({ children }) => <ul className="my-2.5 list-disc space-y-1.5 pl-5 marker:text-muted">{children}</ul>,
  ol: ({ children }) => <ol className="my-2.5 list-decimal space-y-1.5 pl-5 marker:text-muted">{children}</ol>,
  li: ({ children }) => <li>{children}</li>,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-surface-border pl-3 text-muted">{children}</blockquote>
  ),
  hr: () => <hr className="my-3 border-surface-border" />,
  code: ({ className, children }) => {
    const inline = !className;
    return inline ? (
      <code className="rounded bg-surface-raised px-1 py-0.5 text-[0.85em] font-mono">{children}</code>
    ) : (
      <code className="font-mono text-[0.85em]">{children}</code>
    );
  },
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-xl bg-surface-card p-3 text-[0.85em]">{children}</pre>
  ),
  // Bleeds to the screen edge so wide tables get the full width before scrolling.
  table: ({ children }) => (
    <div className="no-scrollbar -mx-4 my-3 overflow-x-auto px-4">
      <table className="w-full border-collapse text-[13px] tabular-nums">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="whitespace-nowrap border-b border-surface-border py-2 pr-4 text-left font-medium text-muted last:pr-0">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-surface-border/60 py-2 pr-4 align-top last:pr-0">{children}</td>
  ),
};

const plugins = [remarkGfm];

// Memoized: parsing is the expensive part of a chat bubble, and only the reply
// being streamed ever changes.
export const Markdown = memo(function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={plugins} components={components}>
      {children}
    </ReactMarkdown>
  );
});
