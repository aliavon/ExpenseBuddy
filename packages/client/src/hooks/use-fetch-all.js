import { useState, useEffect, useMemo } from 'react';

import useLazyFetch from './use-lazy-fetch';

export default function useFetchAll(urls = [], options) {
  const [arr, setArr] = useState([]);
  const [loading, setLoading] = useState(false);

  const [getData] = useLazyFetch();

  const urlsKey = JSON.stringify(urls);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const memoizedUrls = useMemo(() => urls, [urlsKey]);

  useEffect(() => {
    setArr([]);

    if (!memoizedUrls.length) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const run = async () => {
      try {
        let completedCount = 0;
        const totalCount = memoizedUrls.length;

        const promises = memoizedUrls.map(async url => {
          try {
            const data = await getData(url, options);
            setArr(current => [...current, data]);
            return data;
          } catch (error) {
            return null;
          } finally {
            completedCount++;
            if (completedCount === totalCount) {
              setLoading(false);
            }
          }
        });

        await Promise.allSettled(promises);

      } catch (error) {
        console.error('Error in useFetchAll:', error);
        setArr([]);
        setLoading(false);
      }
    };

    run();

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memoizedUrls]);

  return {
    data: arr,
    loading,
  };
}
