import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import credits from '../image-credits.json';

function License({ name, url }: { name: string; url: string | null }) {
  return url ? (
    <a href={url} className="underline">
      {name}
    </a>
  ) : (
    name
  );
}

export async function ImageCredits({ locale }: { locale: string }) {
  const t = await getTranslations('Legal');

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 md:py-14">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold md:text-[26px]">
          {t('credits.title')}
        </h1>
        <p className="text-[15px] leading-relaxed">{t('credits.intro')}</p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-[17px] font-bold">{t('credits.off')}</h2>
        <p className="text-[15px] leading-relaxed">
          {t.rich('credits.offText', {
            link: (chunks) => (
              <a
                href="https://world.openfoodfacts.org/terms-of-use"
                className="underline"
              >
                {chunks}
              </a>
            ),
          })}
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-[17px] font-bold">{t('credits.wger')}</h2>
        <p className="text-[15px] leading-relaxed">
          {t.rich('credits.wgerText', {
            link: (chunks) => (
              <a href="https://wger.de" className="underline">
                {chunks}
              </a>
            ),
          })}
        </p>
        <ul className="flex flex-col gap-2 text-sm">
          {credits.wger.map((credit) => (
            <li
              key={`${credit.author}|${credit.license}`}
              className="[overflow-wrap:anywhere]"
            >
              {credit.author || t('credits.unknownAuthor')},{' '}
              <License name={credit.license} url={credit.licenseUrl} />
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-[17px] font-bold">{t('credits.wikimedia')}</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {credits.wikimedia.map((credit) => (
            <li key={credit.url} className="[overflow-wrap:anywhere]">
              <a href={credit.url} className="underline">
                {credit.title}
              </a>
              , {credit.author || t('credits.unknownAuthor')},{' '}
              <License name={credit.license} url={credit.licenseUrl} />
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-line pt-4 text-sm">
        <Link href={`/${locale}`} className="underline">
          {t('backToApp')}
        </Link>
      </footer>
    </main>
  );
}
