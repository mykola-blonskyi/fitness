import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export async function LegalLinks({
  locale,
  className = '',
}: {
  locale: string;
  className?: string;
}) {
  const t = await getTranslations('Legal');
  return (
    <nav
      className={`flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted ${className}`}
    >
      <Link href={`/${locale}/terms`} className="underline hover:text-ink">
        {t('terms.title')}
      </Link>
      <Link href={`/${locale}/privacy`} className="underline hover:text-ink">
        {t('privacy.title')}
      </Link>
      <Link href={`/${locale}/credits`} className="underline hover:text-ink">
        {t('credits.title')}
      </Link>
    </nav>
  );
}
