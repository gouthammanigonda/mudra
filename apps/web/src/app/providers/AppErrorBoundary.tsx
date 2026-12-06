import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { failed: boolean };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main>
          <h1>Something went wrong.</h1>
          <p>Reload Mudra to try again.</p>
          <a href="/">Return to Mudra</a>
        </main>
      );
    }
    return this.props.children;
  }
}
