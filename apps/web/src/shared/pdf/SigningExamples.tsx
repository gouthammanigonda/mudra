import { useState } from 'react';
import { Sheet, Typography } from '../ui';
import { MarkCreation, type MarkInk, type MarkMode, type MarkStyle } from './MarkCreation';
import { SigningNavigator, type SigningField } from './SigningNavigator';
import { SigningReview, SubmissionStatus } from './SigningReview';

const fields: readonly SigningField[] = [
  { id: 'name', label: 'Name', pageLabel: 'Page 1', required: true, state: 'complete' },
  { id: 'text', label: 'Text', pageLabel: 'Page 1', required: false, state: 'empty' },
  { id: 'sign', label: 'Signature', pageLabel: 'Page 2', required: true, state: 'empty' },
];

export function SigningExamples({
  variant = 'all',
}: {
  variant?:
    | 'all'
    | 'navigator'
    | 'complete'
    | 'mark-type'
    | 'mark-draw'
    | 'mark-upload'
    | 'initials'
    | 'review'
    | 'pending'
    | 'send'
    | 'status';
}) {
  const [currentId, setCurrentId] = useState('name');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mode, setMode] = useState<MarkMode>(
    variant === 'mark-draw' ? 'draw' : variant === 'mark-upload' ? 'upload' : 'type',
  );
  const [text, setText] = useState('');
  const [style, setStyle] = useState<MarkStyle>('Allura');
  const [ink, setInk] = useState<MarkInk>('black');
  const [message, setMessage] = useState('');

  function selectField(id: string) {
    setCurrentId(id);
    setSheetOpen(false);
    setMessage('Field requested: ' + id);
  }

  const navigatorProps = {
    fields:
      variant === 'complete'
        ? fields.map((field): SigningField => ({ ...field, state: 'complete' }))
        : fields,
    currentId,
    onSelect: selectField,
    onReview: () => setMessage('Review requested'),
  };

  return (
    <>
      {['all', 'navigator', 'complete'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-31 Field navigator
          </Typography>
          <SigningNavigator {...navigatorProps} onOpenFields={() => setSheetOpen(true)} />
          <Sheet title="Your fields" open={sheetOpen} onClose={() => setSheetOpen(false)}>
            <SigningNavigator {...navigatorProps} />
          </Sheet>
        </section>
      )}
      {['all', 'mark-type', 'mark-draw', 'mark-upload', 'initials'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-32 Mark creation
          </Typography>
          <MarkCreation
            kind={variant === 'initials' ? 'initials' : 'signature'}
            mode={mode}
            text={text}
            style={style}
            ink={ink}
            drawSurface={<p>Drawing surface specimen — drawing is not implemented.</p>}
            preview={<span>{text || 'No mark'} (sample preview)</span>}
            savedPreview={<span>Example saved mark</span>}
            canApply={mode === 'type' && Boolean(text.trim())}
            emptyMatchingCount={2}
            onModeChange={setMode}
            onTextChange={setText}
            onStyleChange={setStyle}
            onInkChange={setInk}
            onFiles={() => setMessage('File selection requested')}
            onClear={() => setText('')}
            onCancel={() => setMessage('Cancel requested')}
            onApply={() => setMessage('Apply requested')}
            onUseExisting={() => setMessage('Existing mark requested')}
            onApplyAllRequest={() => setMessage('Apply to all confirmation requested')}
          />
        </section>
      )}
      {['all', 'review', 'pending', 'send', 'status'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-33 Review and submission
          </Typography>
          {(variant === 'all' || variant === 'review') && (
            <>
              <SigningReview
                mode="sign"
                items={[
                  { id: 'name', label: 'Name', value: 'Alex Morgan' },
                  { id: 'sign', label: 'Signature', value: 'Empty', issue: 'Required field' },
                ]}
                canFinish
                onEdit={selectField}
                onBack={() => setMessage('Back requested')}
                onFinish={() => setMessage('Finish requested')}
              />
              <SigningReview
                mode="sign"
                items={[{ id: 'name', label: 'Name', value: 'Alex Morgan' }]}
                canFinish
                onEdit={selectField}
                onBack={() => setMessage('Back requested')}
                onFinish={() => setMessage('Finish requested')}
              />
            </>
          )}
          {variant === 'pending' && (
            <SigningReview
              mode="sign"
              items={[{ id: 'name', label: 'Name', value: 'Alex Morgan' }]}
              canFinish
              pending
              onEdit={selectField}
              onBack={() => setMessage('Back requested')}
              onFinish={() => setMessage('Finish requested')}
            />
          )}
          {variant === 'send' && (
            <SigningReview
              mode="send"
              items={[{ id: 'name', label: 'Recipient', value: 'Alex Morgan' }]}
              canFinish
              onEdit={selectField}
              onBack={() => setMessage('Back requested')}
              onFinish={() => setMessage('Send requested')}
            />
          )}
          {(variant === 'all' || variant === 'status') && (
            <>
              <SubmissionStatus state="waiting" onRefresh={() => setMessage('Refresh requested')} />
              <SubmissionStatus state="finalizing" />
              <SubmissionStatus state="unavailable" />
              <SubmissionStatus
                state="completed"
                onViewFinal={() => setMessage('View requested')}
                onDownloadFinal={() => setMessage('Download requested')}
              />
            </>
          )}
        </section>
      )}
      <p role="status">{message}</p>
    </>
  );
}
