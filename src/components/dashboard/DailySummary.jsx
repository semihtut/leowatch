import { useLanguage } from '../../contexts/LanguageContext';

export default function DailySummary({ date, count }) {
  const { language } = useLanguage();

  const formattedDate = new Date(date).toLocaleDateString(language === 'fi' ? 'fi-FI' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <header className="pt-2 pb-2">
      {typeof count === 'number' && (
        <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          {language === 'fi' ? 'Seurannassa' : 'Actively tracking'}
          <span className="font-medium text-[var(--text-primary)]">
            {count} {language === 'fi' ? 'uhkaa' : 'threats'}
          </span>
        </p>
      )}
      <h1 className="title-fade text-4xl font-medium tracking-tight sm:text-5xl">
        {formattedDate}
      </h1>
      <p className="mt-3 max-w-xl text-base text-[var(--text-secondary)]">
        {language === 'fi' ? 'Päivittäiset tietoturvauhkatiedotteet selkokielellä' : 'Daily security threat briefings in plain English'}
      </p>
    </header>
  );
}
