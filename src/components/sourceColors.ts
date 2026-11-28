import type { SourceColor } from '../types';

export const SOURCE_COLOR_STYLES: Record<
  SourceColor,
  {
    badge: string;
    dot: string;
    ring: string;
    label: string;
  }
> = {
  cyan: {
    badge:
      'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
    dot: 'bg-cyan-500',
    ring: 'ring-cyan-500',
    label: '青色',
  },
  amber: {
    badge:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    dot: 'bg-amber-500',
    ring: 'ring-amber-500',
    label: '琥珀',
  },
  violet: {
    badge:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    dot: 'bg-violet-500',
    ring: 'ring-violet-500',
    label: '紫罗兰',
  },
  emerald: {
    badge:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    dot: 'bg-emerald-500',
    ring: 'ring-emerald-500',
    label: '翡翠',
  },
  rose: {
    badge:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    dot: 'bg-rose-500',
    ring: 'ring-rose-500',
    label: '玫瑰',
  },
  blue: {
    badge:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    dot: 'bg-blue-500',
    ring: 'ring-blue-500',
    label: '蓝海',
  },
};

export const ALL_SOURCE_COLORS: SourceColor[] = [
  'cyan',
  'amber',
  'violet',
  'emerald',
  'rose',
  'blue',
];
