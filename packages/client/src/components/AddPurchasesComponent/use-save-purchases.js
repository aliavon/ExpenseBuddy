import { useCallback, useState } from 'react';
import { useLazyQuery, useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import { ADD_PURCHASES_QUERY, GET_ITEMS_BY_NAMES_QUERY, ADD_ITEMS_MUTATION } from '../../gql';
import {
  indexItems,
  missingItems,
  withItemIds,
  ItemNotFoundError,
} from './utils/item-matching';

export const useSavePurchases = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [addPurchases] = useMutation(ADD_PURCHASES_QUERY);
  const [addItems] = useMutation(ADD_ITEMS_MUTATION);
  const [getItems] = useLazyQuery(GET_ITEMS_BY_NAMES_QUERY);

  // Resolves true when the purchases were saved and false when they were not (the reason is
  // shown in a toast), so the caller keeps the rows the user typed after a failure.
  const savePurchases = useCallback(async ({ purchases }) => {
    try {
      setLoading(true);

      const names = [...new Set(purchases.map(({ name }) => name))];
      // network-only: a cached answer from an earlier save would not list items created since
      const { data } = await getItems({ variables: { names }, fetchPolicy: 'network-only' });
      const itemsByKey = indexItems(data?.items);

      const itemsToCreate = missingItems(purchases, itemsByKey);
      if (itemsToCreate.length) {
        const res = await addItems({ variables: { items: itemsToCreate } });
        indexItems(res?.data?.addItems).forEach((item, key) => itemsByKey.set(key, item));
      }

      const purchasesToCreate = withItemIds(purchases, itemsByKey);

      await addPurchases({ variables: { purchases: purchasesToCreate } });
      toaster.positive(t('purchases.add.saved'), { autoHideDuration: 3000 });
      return true;
    } catch (error) {
      const message = error instanceof ItemNotFoundError
        ? t('purchases.add.itemNotFound', { name: error.itemName, category: error.category })
        : error.message;
      toaster.negative(message, { autoHideDuration: 5000 });
      console.error('Error saving purchases:', error);
      return false;
    } finally {
      setLoading(false);
    }
  }, [
    getItems,
    addItems,
    addPurchases,
    t,
  ]);

  return [savePurchases, { loading }];
};
