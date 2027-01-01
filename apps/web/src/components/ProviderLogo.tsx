import { providerName } from '@/lib/form-copy';
import { providerLogo } from '@/lib/providers';
import { Icon } from './ui';

/** The wallet's or bank's own logo; a bank icon for one we have no logo of. */
export function ProviderLogo({ code, size = 'md' }: { code: string; size?: 'sm' | 'md' | 'lg' }) {
  const src = providerLogo(code);
  return (
    <span className={`provider-logo ${size}`}>
      {src ? (
        <img src={src} alt="" width={48} height={48} />
      ) : (
        <Icon name="bank" label={providerName(code)} />
      )}
    </span>
  );
}
