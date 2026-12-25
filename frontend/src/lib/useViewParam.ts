import { useSearchParams } from 'react-router-dom';

/** The open sub-page of a long page, in the address (`?view=…`), so Back, refresh and links work. */
export function useViewParam(): [string | null, (view: string) => void] {
  const [params, setParams] = useSearchParams();
  const setView = (view: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('view', view);
      return next;
    });
  return [params.get('view'), setView];
}
