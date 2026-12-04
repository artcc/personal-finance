import { useSearchParams } from 'react-router-dom';

export const monthPattern = /^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/;

export function withMonth(path: string, month: string | null | undefined) {
  return month && monthPattern.test(month) ? `${path}?month=${month}` : path;
}

export function useWorkspaceMonth() {
  const [params, setParams] = useSearchParams();
  const value = params.get('month') ?? '';
  const month = monthPattern.test(value) ? value : '';
  function setMonth(next: string) {
    if (next && !monthPattern.test(next)) return;
    setParams((previous) => {
      const updated = new URLSearchParams(previous);
      if (next) updated.set('month', next);
      else updated.delete('month');
      return updated;
    });
  }
  return { month, setMonth };
}
