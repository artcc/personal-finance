import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { encodeThumbnail } from './thumbnail';

type EmblemProps = { image: string | null | undefined; icon: 'accounts' | 'income' };
export function RecordEmblem({ image, icon }: EmblemProps) {
  return (
    <span className="account-emblem record-image" aria-hidden="true">
      {image ? <img src={`data:image/png;base64,${image}`} alt="" /> : <Icon name={icon} />}
    </span>
  );
}

async function thumbnail(file: File): Promise<string> {
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 4 * 1024 * 1024
  ) {
    throw new Error('Invalid image');
  }
  const url = URL.createObjectURL(file);
  try {
    const source = new Image();
    source.src = url;
    await source.decode();
    const scale = Math.min(1, 96 / Math.max(source.naturalWidth, source.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image conversion unavailable');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return await encodeThumbnail(context.getImageData(0, 0, canvas.width, canvas.height));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function RecordImageField({
  icon,
  label,
  image,
  onChange,
  onBusy,
}: EmblemProps & {
  label: string;
  onChange: (image: string | null) => void;
  onBusy: (value: boolean) => void;
}) {
  const { t } = useTranslation('finance');
  const id = useId();
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className="record-image-controls">
        <RecordEmblem image={image} icon={icon} />
        <input
          id={id}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            onBusy(true);
            setInvalid(false);
            try {
              onChange(await thumbnail(file));
            } catch {
              setInvalid(true);
            } finally {
              onBusy(false);
            }
          }}
        />
        {image && (
          <Button
            variant="outline"
            onClick={() => {
              setInvalid(false);
              onChange(null);
            }}
          >
            {t('removeImage')}
          </Button>
        )}
      </div>
      {invalid && (
        <p className="field-error" id={`${id}-error`} role="alert">
          {t('invalidImage')}
        </p>
      )}
    </div>
  );
}
