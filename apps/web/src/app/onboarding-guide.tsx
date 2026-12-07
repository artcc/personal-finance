import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui/button';
import { formatMoney, type Money } from '../features/finance/presentation';

const steps = [
  { name: 'welcome', example: [] },
  {
    name: 'overview',
    example: [
      ['planning:spendableIncome', '200000'],
      ['planning:monthlyExpenses', '90000'],
      ['planning:investment', '20000'],
      ['planning:availability', '90000'],
    ],
  },
  {
    name: 'setup',
    example: [
      ['sources:annualAmount', '24000'],
      ['planning:provisions', '2000'],
    ],
  },
  { name: 'destinations', example: [['insuranceSpace', '2000']] },
  {
    name: 'tracking',
    example: [
      ['planning:investment', '20000'],
      ['recordedContribution', '15000'],
    ],
  },
  { name: 'agentAccess', example: [] },
  { name: 'farewell', example: [] },
] as const;

export function OnboardingGuide({
  currency,
  onDismiss,
}: {
  currency: Money['currency'];
  onDismiss: () => void;
}) {
  const { t } = useTranslation('onboarding');
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = steps[index]!;
  const last = index === steps.length - 1;
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useLayoutEffect(() => {
    heading.current?.focus();
  }, [index]);

  return (
    <dialog
      className="onboarding-dialog"
      ref={dialog}
      aria-labelledby="guide-title"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
    >
      <div className="guide-content">
        <div className="guide-header">
          <span className="brand-mark" aria-hidden="true" />
          <p id="guide-progress">{t('progress', { step: index + 1, total: steps.length })}</p>
        </div>
        <h2
          id="guide-title"
          key={step.name}
          tabIndex={-1}
          ref={heading}
          aria-describedby="guide-progress"
        >
          {t(`${step.name}Title`)}
        </h2>
        <p>{t(`${step.name}Body`)}</p>
        {step.example.length > 0 && (
          <figure className="guide-example">
            <figcaption>{t('example')}</figcaption>
            <dl>
              {step.example.map(([label, minorUnits]) => (
                <div key={label}>
                  <dt>{t(label)}</dt>
                  <dd>{formatMoney({ currency, minorUnits })}</dd>
                </div>
              ))}
            </dl>
          </figure>
        )}
      </div>
      <footer className="guide-actions">
        <Button className="guide-skip" variant="outline" onClick={onDismiss}>
          {t('skip')}
        </Button>
        {index > 0 && (
          <Button variant="outline" onClick={() => setIndex(index - 1)}>
            {t('finance:previous')}
          </Button>
        )}
        <Button onClick={last ? onDismiss : () => setIndex(index + 1)}>
          {t(last ? 'finish' : index === 0 ? 'start' : 'finance:next')}
        </Button>
      </footer>
    </dialog>
  );
}
