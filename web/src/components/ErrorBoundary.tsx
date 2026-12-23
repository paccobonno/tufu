import { Component, type ReactNode } from 'react'
import i18n from '../lib/i18n'
import { supabase } from '../lib/supabase'

const RELEASE = 'web ' + (import.meta.env.VITE_RELEASE ?? 'dev')

/** Envoie une erreur au portail (table client_errors), avec limitation côté base. */
export function reportError(message: string, stack?: string) {
  supabase.rpc('report_error', { app: 'web', release: RELEASE, message: message.slice(0, 500), stack: (stack ?? '').slice(0, 4000), url: location.pathname }).then(() => {}, () => {})
}

export function installGlobalErrorHandlers() {
  addEventListener('error', (e) => reportError(e.message, e.error?.stack))
  addEventListener('unhandledrejection', (e) => reportError(String(e.reason?.message ?? e.reason), e.reason?.stack))
}

export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { reportError(error.message, error.stack) }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="login"><div className="card" style={{ maxWidth: 420 }}>
        <h1>{i18n.t('err.title')}</h1><p>{i18n.t('err.body')}</p>
        <button className="btn em" onClick={() => location.reload()}>{i18n.t('err.reload')}</button>
      </div></div>
    )
  }
}
