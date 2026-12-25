import { useSearchParams } from 'react-router-dom';

/** The open sub-page of a long page, in the address (`?view=…`), so Back, refresh and links work.
 * Another `name` is for sub-pages inside a sub-page. */
export function useViewParam(name = 'view'): [string | null, (view: string) => void] {
  const [params, setParams] = useSearchParams();
  const setView = (view: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set(name, view);
      return next;
    });
  return [params.get(name), setView];
}
