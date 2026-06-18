'use client';

import { Component, ReactNode } from 'react';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { EXPLORER } from '@/lib/contract';

interface Props {
  children: ReactNode;
}
interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: String((error as { message?: string })?.message ?? error) };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="mx-auto my-16 w-[min(92vw,560px)] rounded-ticket border border-pink/40 bg-plum2 p-7 text-center">
        <TriangleAlert className="mx-auto mb-4 h-10 w-10 text-pink" aria-hidden />
        <h2 className="display mb-2 text-2xl text-ink">The carousel jammed</h2>
        <p className="mb-5 text-sm leading-relaxed text-muted">
          Something stopped the ride mid-spin. The chain data is safe; this is only the booth.
        </p>
        <p className="mono mb-6 break-words rounded-lg border border-edge bg-plum3/50 px-3 py-2 text-xs text-faint">
          {this.state.message.slice(0, 240) || 'Unknown error'}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2 text-sm font-semibold text-plum transition-transform hover:scale-[1.03]"
          >
            <RotateCw className="h-4 w-4" aria-hidden /> Retry the ride
          </button>
          <a
            href={EXPLORER}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-edge px-5 py-2 text-sm text-muted transition-colors hover:text-ink"
          >
            Open explorer
          </a>
        </div>
      </div>
    );
  }
}
