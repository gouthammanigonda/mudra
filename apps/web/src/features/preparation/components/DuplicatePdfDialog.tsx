import { Button, Dialog } from '../../../shared/ui';

type Props = {
  name: string | null;
  onDecision: (allow: boolean) => void;
};

/** A duplicate is intentional only after an explicit user decision. */
export function DuplicatePdfDialog({ name, onDecision }: Props) {
  return (
    <Dialog
      title="Duplicate PDF"
      open={name !== null}
      onClose={() => onDecision(false)}
      footer={
        <>
          <Button label="Skip duplicate" variant="secondary" onClick={() => onDecision(false)} />
          <Button label="Add another copy" onClick={() => onDecision(true)} />
        </>
      }
    >
      <p>{name} has the same contents as a PDF already added.</p>
      <p>Adding another copy creates separate pages and counts towards the upload limits.</p>
    </Dialog>
  );
}
