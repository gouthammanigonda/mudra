import { ConfigProvider } from 'antd';
import {
  createContext,
  useContext,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { getThemeVariables } from '../styles/themeVariables';
import { createAntTheme } from './antTheme';
import {
  resolveScopeTheme,
  type ScopeTheme,
  type ThemeMode,
  type ThemeSelection,
} from './themeSelection';

const defaultSelection: ThemeSelection = { kind: 'preset', preset: 'Light' };
const darkMedia = '(prefers-color-scheme: dark)';

function subscribeSystemTheme(onChange: () => void) {
  const media = window.matchMedia(darkMedia);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function getSystemTheme() {
  return window.matchMedia(darkMedia).matches;
}

type ThemeContext = ScopeTheme & { portalHost: HTMLElement };
const ScopeContext = createContext<ThemeContext | null>(null);

/** Modal/Drawer wrappers must explicitly use this host, not document.body. */
export function useThemeScope(): ThemeContext {
  const context = useContext(ScopeContext);
  if (!context) throw new Error('Mudra UI requires a ThemeScope');
  return context;
}

type Props = {
  mode: ThemeMode;
  selection?: ThemeSelection;
  children: ReactNode;
};

export function ThemeScope({ mode, selection = defaultSelection, children }: Props) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const id = useId();
  const scopeKey = `mudra-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const prefersDark = useSyncExternalStore(subscribeSystemTheme, getSystemTheme, () => false);
  const result = useMemo(
    () => resolveScopeTheme(mode, selection, prefersDark),
    [mode, selection, prefersDark],
  );
  const variables = useMemo(() => getThemeVariables(result.theme), [result.theme]);
  const config = useMemo(() => createAntTheme(result.theme, scopeKey), [result.theme, scopeKey]);
  const context = useMemo(() => (host ? { ...result, portalHost: host } : null), [result, host]);

  // Mount children only after the container exists, including initially open popups.
  return (
    <div
      ref={setHost}
      className={mode === 'preview' ? 'mudra-scope mudra-preview' : 'mudra-scope mudra-app-scope'}
      data-theme={result.theme.preset}
      data-theme-fallback={result.fallback ?? undefined}
      style={variables as CSSProperties}
    >
      {host && context && (
        <ScopeContext.Provider value={context}>
          <ConfigProvider theme={config} getPopupContainer={() => host}>
            {children}
          </ConfigProvider>
        </ScopeContext.Provider>
      )}
    </div>
  );
}
