import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Button } from './Button'

interface Props {
  children: ReactNode
  /** Changing this clears a caught error — pass the current pathname. */
  resetKey?: string
}
interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // In production this would report to an error service (e.g. Sentry).
    console.error('Unhandled error:', error, info)
  }

  handleReset = () => this.setState({ error: null })

  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto flex min-h-[60dvh] max-w-content flex-col items-start justify-center px-6">
          <p className="eyebrow mb-3">Something went wrong</p>
          <h1 className="answer">This screen hit an error.</h1>
          <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-muted">
            The rest of the app is fine. Try again, and if it keeps happening the details are in the console.
          </p>
          <Button className="mt-6" onClick={this.handleReset}>
            Try again
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}
