import { Drawer, Modal } from 'antd';
import type { ReactNode } from 'react';
import { useThemeScope } from '../../theme/ThemeScope';

type OverlayProps = {
  title: string;
  open: boolean;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  onClosed?: () => void;
  pending?: boolean;
};

/** Controlled overlays never use document.body or global Ant Design static APIs. */
export function Dialog({
  title,
  open,
  children,
  footer,
  onClose,
  onClosed,
  pending = false,
  wide = false,
  mark = false,
}: OverlayProps & { wide?: boolean; mark?: boolean }) {
  const { portalHost } = useThemeScope();
  return (
    <Modal
      title={title}
      open={open}
      footer={footer ?? null}
      onCancel={onClose}
      afterClose={() => onClosed?.()}
      getContainer={() => portalHost}
      className="mudra-dialog"
      width={wide ? 760 : mark ? 540 : 440}
      styles={{
        root: { maxWidth: 'calc(100% - 2rem)' },
        container: {
          border: '1px solid var(--control-border)',
          borderRadius: 'var(--major-radius)',
          overflowWrap: 'anywhere',
        },
      }}
      maskClosable={false}
      closable={!pending}
      keyboard={!pending}
      destroyOnHidden
    >
      {children}
    </Modal>
  );
}

export function Sheet({
  title,
  open,
  children,
  footer,
  onClose,
  onClosed,
  pending = false,
  placement = 'right',
}: OverlayProps & { placement?: 'left' | 'right' }) {
  const { portalHost } = useThemeScope();
  return (
    <Drawer
      title={title}
      open={open}
      footer={footer}
      onClose={onClose}
      afterOpenChange={(visible) => {
        if (!visible) onClosed?.();
      }}
      getContainer={() => portalHost}
      className="mudra-sheet"
      placement={placement}
      width={420}
      maskClosable={false}
      closable={!pending}
      keyboard={!pending}
      destroyOnHidden
    >
      {children}
    </Drawer>
  );
}
