'use client';

import type { Category } from '@/lib/types';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeWidget } from '../calme';
import { quickStats } from './stats';
import { Figure, Figures } from '@/components/ui/Parts';

/**
 * Calme overview: the number of services in large, then the other counts on
 * one quiet line.
 */
export default function CalmeQuickStats({ categories, editMode }: { categories: Category[]; editMode?: boolean }) {
  const { t } = useI18n();
  const stats = quickStats(categories);
  const others = [
    { label: t('Catégories'), value: stats.categories },
    { label: t('Liens'), value: stats.links },
    { label: t('Ports'), value: stats.ports },
  ];
  return (
    <CalmeWidget title={t('Vue d&apos;ensemble')} editMode={editMode}>
      <Figures>
        <Figure size="l" value={stats.services} label={t('Services')} />
        {others.map(item => <Figure key={item.label} value={item.value} label={item.label} />)}
      </Figures>
    </CalmeWidget>
  );
}
