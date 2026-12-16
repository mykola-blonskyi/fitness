import { ImageCredits } from '@features/legal';

export default async function CreditsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <ImageCredits locale={locale} />;
}
