'use client';

import { useState } from 'react';
import { Icon } from '@digital-ekub/web-kit/ui';
import { errorText } from '@/lib/api';
import { uploadFile, UploadError, UPLOAD_TYPES, type UploadPurpose, type UploadStep } from '@/lib/upload';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

const STEP_TEXT: Record<UploadStep, string> = {
  hashing: msg('Preparing…'),
  uploading: msg('Uploading…'),
  scanning: msg('Checking the file…'),
  ready: msg('Ready'),
};

/** One file: uploads as soon as it is chosen, so the form only submits checked files. */
export function FilePicker({
  id,
  label,
  onReady,
  purpose = 'KYC_DOCUMENT',
  hint = msg('JPG, PNG or PDF. A clear photo of the whole document.'),
}: {
  id: string;
  label: string;
  purpose?: UploadPurpose;
  hint?: string;
  onReady: (fileId: string | null) => void;
}) {
  const t = useT();
  const [state, setState] = useState<{ step?: UploadStep; error?: string }>({});
  return (
    <div className="field wide">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="file"
        accept={UPLOAD_TYPES.join(',')}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          onReady(null);
          if (!file) return setState({});
          try {
            const f = await uploadFile(file, purpose, (step) => setState({ step }));
            onReady(f.id);
          } catch (err) {
            setState({ error: err instanceof UploadError ? t(err.message) : errorText(err) });
          }
        }}
      />
      {state.step && (
        <p className={`file-status ${state.step === 'ready' ? 'ready' : ''}`} role="status">
          <Icon name={state.step === 'ready' ? 'checkCircle' : 'upload'} />
          {t(STEP_TEXT[state.step])}
        </p>
      )}
      {state.error && <span className="field-error">{state.error}</span>}
      {!state.step && !state.error && <span className="hint">{t(hint)}</span>}
    </div>
  );
}
