// Parse steps from text
const parseSteps = (text) => {
  if (!text) return [];

  // Split by "Step X:" pattern
  const parts = text.split(/Step\s*\d+\s*:/i);

  const steps = parts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part, index) => ({
      number: index + 1,
      text: part.replace(/\.$/, '').trim(),
    }));

  if (steps.length > 1) {
    return steps;
  }

  // Fallback: split by sentences if no "Step X:" pattern found
  const sentences = text.split(/\.\s+/).filter((s) => s.trim().length > 0);
  return sentences.map((sentence, index) => ({
    number: index + 1,
    text: sentence.trim().replace(/\.$/, ''),
  }));
};

// The attack really is a sequence, so the numbers carry meaning here.
export default function AttackFlow({ attackText }) {
  const steps = parseSteps(attackText);

  if (steps.length === 0) return null;

  return (
    <div>
      <h3 className="flex items-baseline gap-2 font-medium text-[var(--text-primary)]">
        How attackers do it
        <span className="text-xs font-normal text-[var(--text-muted)]">{steps.length} steps</span>
      </h3>

      <ol className="mt-4">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          return (
            <li key={index} className="relative flex gap-4 pb-5 last:pb-0">
              {!isLast && (
                <span className="absolute left-[13px] top-8 bottom-0 w-px bg-[var(--border-default)]" aria-hidden="true" />
              )}
              <span className="relative z-10 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-primary)] text-xs font-medium text-[var(--text-secondary)]">
                {step.number}
              </span>
              <p className="pt-0.5 leading-relaxed text-[var(--text-secondary)]">{step.text}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
