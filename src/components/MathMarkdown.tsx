import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

interface MathMarkdownProps {
  children: string;
  className?: string;
}

interface MarkdownRenderBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface MarkdownRenderBoundaryState {
  hasError: boolean;
}

class MarkdownRenderBoundary extends React.Component<
  MarkdownRenderBoundaryProps,
  MarkdownRenderBoundaryState
> {
  state: MarkdownRenderBoundaryState = { hasError: false };

  static getDerivedStateFromError(): MarkdownRenderBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: MarkdownRenderBoundaryProps) {
    if (this.state.hasError && prevProps.children !== this.props.children) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * MathMarkdown Component - Renders markdown with perfect LaTeX/KaTeX math support
 * 
 * Supports:
 * - Inline: $equation$ 
 * - Block: $$equation$$
 * - All standard markdown features
 * - Aligned equations with proper spacing
 */
export const MathMarkdown: React.FC<MathMarkdownProps> = ({ children, className = '' }) => {
  const safeContent = String(children || '').replace(/\u0000/g, '').trim();
  const fallback = (
    <pre className="whitespace-pre-wrap break-words rounded-md bg-muted/40 p-2 text-xs leading-relaxed">
      {safeContent}
    </pre>
  );

  return (
    <div className={`prose prose-sm dark:prose-invert max-w-none math-markdown ${className}`}>
      <MarkdownRenderBoundary fallback={fallback}>
        <ReactMarkdown
          remarkPlugins={[remarkMath]}
          rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: 'ignore' }]]}
          components={{
            // Optimize code block rendering
            code: ({ node, children, ...props }: any) => (
              <code
                className="bg-muted/40 px-1.5 py-0.5 rounded text-xs font-mono break-words"
                {...props}
              >
                {children}
              </code>
            ),
            // Optimize heading rendering
            h1: ({ node, ...props }: any) => (
              <h1 className="text-2xl font-bold mt-4 mb-2" {...props} />
            ),
            h2: ({ node, ...props }: any) => (
              <h2 className="text-xl font-bold mt-3 mb-2" {...props} />
            ),
            h3: ({ node, ...props }: any) => (
              <h3 className="text-lg font-semibold mt-2 mb-1" {...props} />
            ),
            // Add proper list styling
            ul: ({ node, ...props }: any) => (
              <ul className="list-disc list-inside space-y-1" {...props} />
            ),
            ol: ({ node, ...props }: any) => (
              <ol className="list-decimal list-inside space-y-1" {...props} />
            ),
            // Proper paragraph spacing
            p: ({ node, ...props }: any) => (
              <div className="text-sm leading-relaxed my-2" {...props} />
            ),
            // Table styling
            table: ({ node, ...props }: any) => (
              <table className="w-full border-collapse border border-border my-2" {...props} />
            ),
            th: ({ node, ...props }: any) => (
              <th className="border border-border px-2 py-1 bg-muted" {...props} />
            ),
            td: ({ node, ...props }: any) => (
              <td className="border border-border px-2 py-1" {...props} />
            ),
            // Link styling
            a: ({ node, ...props }: any) => (
              <a className="text-blue-500 hover:underline" {...props} />
            ),
          }}
        >
          {safeContent}
        </ReactMarkdown>
      </MarkdownRenderBoundary>
    </div>
  );
};

export default MathMarkdown;
