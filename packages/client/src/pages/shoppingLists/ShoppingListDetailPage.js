import React, { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@apollo/client';
import { Block } from 'baseui/block';
import { Button, SIZE } from 'baseui/button';
import { Checkbox } from 'baseui/checkbox';
import { Spinner } from 'baseui/spinner';
import { LabelLarge, ParagraphSmall } from 'baseui/typography';
import { useTranslation } from 'react-i18next';

import {
  AddShoppingListItemModal,
  PopulateFromLowStockModal,
  DeleteShoppingListDialog,
  DeleteShoppingListLineDialog,
} from '../../components/ShoppingList';
import routes from '../../constants/routes';
import useBreakpoint from '../../hooks/use-breakpoint';
import { BREAKPOINT, MIN_TOUCH_TARGET } from '../../constants/breakpoints';
import { getPriorityLabelKey } from '../../constants/shoppingListPriorities';
import {
  GET_SHOPPING_LIST_QUERY,
  UPDATE_SHOPPING_LIST_ITEMS_MUTATION,
  UPDATE_SHOPPING_LIST_MUTATION,
} from '../../gql/shoppingLists';

const ShoppingListDetailPage = () => {
  const { t } = useTranslation();
  const isMobile = useBreakpoint() === BREAKPOINT.MOBILE;
  const { listId } = useParams();
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const [populateOpen, setPopulateOpen] = useState(false);
  const [deleteListOpen, setDeleteListOpen] = useState(false);
  const [lineToDelete, setLineToDelete] = useState(null);

  const { data, loading, error, refetch } = useQuery(GET_SHOPPING_LIST_QUERY, {
    variables: { id: listId },
    skip: !listId,
    fetchPolicy: 'cache-and-network',
  });

  const [updateItems] = useMutation(UPDATE_SHOPPING_LIST_ITEMS_MUTATION, {
    // The global error link already toasts a rejected mutation; a handler here
    // only keeps the mutate() promise from rejecting unhandled.
    onError: () => {},
  });

  const [updateList, { loading: archiving }] = useMutation(
    UPDATE_SHOPPING_LIST_MUTATION,
    { onError: () => {} }
  );

  const list = data?.getShoppingList;

  const setArchived = isArchived => {
    updateList({
      variables: { input: { id: list.id, isArchived } },
      refetchQueries: [{ query: GET_SHOPPING_LIST_QUERY, variables: { id: listId } }],
      awaitRefetchQueries: true,
    });
  };

  const toggleChecked = item => {
    updateItems({
      variables: {
        updates: [{ id: item.id, checked: !item.checked }],
      },
      refetchQueries: [{ query: GET_SHOPPING_LIST_QUERY, variables: { id: listId } }],
    });
  };

  if (loading && !data) {
    return (
      <Block
        display="flex"
        justifyContent="center"
        padding="scale800"
        testid="shopping-list-detail-loading"
      >
        <Spinner />
      </Block>
    );
  }

  if (error) {
    return (
      <Block padding="scale800" testid="shopping-list-detail-error">
        <ParagraphSmall color="negative">
          {error.message}
        </ParagraphSmall>
      </Block>
    );
  }

  if (!list) {
    return (
      <Block padding="scale800" testid="shopping-list-detail-missing">
        <ParagraphSmall>{t('shoppingLists.detail.notFound')}</ParagraphSmall>
        <Block marginTop="scale400">
          <Link to={routes.shoppingLists}>{t('shoppingLists.detail.backToAll')}</Link>
        </Block>
      </Block>
    );
  }

  const items = list.items || [];
  const archived = Boolean(list.isArchived);

  return (
    <Block padding="scale800" testid="shopping-list-detail-page">
      <Block marginBottom="scale500">
        <Link to={routes.shoppingLists}>{t('shoppingLists.detail.allLists')}</Link>
      </Block>

      <Block
        display="flex"
        justifyContent="space-between"
        alignItems="flex-start"
        flexWrap
        marginBottom="scale600"
      >
        <LabelLarge>{list.name}</LabelLarge>
        <Block
          display="flex" gridGap="scale300"
          flexWrap>
          <Button
            size={SIZE.compact}
            disabled={archived}
            onClick={() => setAddOpen(true)}
          >
            {t('shoppingLists.detail.addLine')}
          </Button>
          <Button
            size={SIZE.compact}
            kind="secondary"
            disabled={archived}
            onClick={() => setPopulateOpen(true)}
          >
            {t('shoppingLists.detail.fillLowStock')}
          </Button>
          <Button
            size={SIZE.compact}
            kind="secondary"
            isLoading={archiving}
            onClick={() => setArchived(!archived)}
          >
            {archived ? t('shoppingLists.detail.restore') : t('shoppingLists.detail.archive')}
          </Button>
          <Button
            size={SIZE.compact}
            kind="tertiary"
            onClick={() => setDeleteListOpen(true)}
          >
            {t('shoppingLists.detail.deleteList')}
          </Button>
        </Block>
      </Block>

      {archived && (
        <Block marginBottom="scale400" testid="shopping-list-archived-notice">
          <ParagraphSmall color="contentSecondary">
            {t('shoppingLists.detail.archivedNotice')}
          </ParagraphSmall>
        </Block>
      )}

      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {items.map(item => (
          <li
            key={item.id}
            data-layout={isMobile ? 'compact' : 'row'}
            style={{
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              alignItems: isMobile ? 'stretch' : 'center',
              gap: isMobile ? '8px' : '16px',
              padding: isMobile ? '16px 0' : '12px 0',
              minHeight: isMobile ? `${MIN_TOUCH_TARGET + 12}px` : undefined,
              overflowWrap: 'anywhere',
              borderBottom: '1px solid #eee',
            }}
          >
            <Checkbox
              checked={item.checked}
              disabled={archived}
              onChange={() => toggleChecked(item)}
            >
              <strong>{item.nameSnapshot}</strong>
              {' · '}
              {item.quantity}
              {' '}
              {item.unit}
              {' · '}
              {t(getPriorityLabelKey(item.priority), { defaultValue: item.priority })}
              {item.note ? ` — ${item.note}` : ''}
            </Checkbox>
            <Button
              size={SIZE.mini}
              kind="tertiary"
              onClick={() => setLineToDelete(item)}
            >
              {t('shoppingLists.detail.remove')}
            </Button>
          </li>
        ))}
      </ul>

      {items.length === 0 && (
        <ParagraphSmall color="contentSecondary">
          {t('shoppingLists.detail.emptyLines')}
        </ParagraphSmall>
      )}

      <AddShoppingListItemModal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        refetch={refetch}
        shoppingListId={list.id}
      />
      <PopulateFromLowStockModal
        isOpen={populateOpen}
        onClose={() => setPopulateOpen(false)}
        refetch={refetch}
        shoppingListId={list.id}
      />
      <DeleteShoppingListDialog
        list={deleteListOpen ? list : null}
        isOpen={deleteListOpen}
        onClose={() => setDeleteListOpen(false)}
        refetch={() => {}}
        onDeleted={() => navigate(routes.shoppingLists)}
      />
      <DeleteShoppingListLineDialog
        item={lineToDelete}
        isOpen={Boolean(lineToDelete)}
        onClose={() => setLineToDelete(null)}
        refetch={refetch}
      />
    </Block>
  );
};

export default ShoppingListDetailPage;
