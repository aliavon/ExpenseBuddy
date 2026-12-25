import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { useNavigate } from 'react-router-dom';
import { Block } from 'baseui/block';
import { Button, SIZE, SHAPE } from 'baseui/button';
import { Card, StyledBody } from 'baseui/card';
import { Spinner } from 'baseui/spinner';
import { LabelLarge, ParagraphSmall } from 'baseui/typography';
import { useTranslation } from 'react-i18next';

import {
  CreateShoppingListModal,
  DeleteShoppingListDialog,
} from '../../components/ShoppingList';
import { Plus } from '../../icons';
import { shoppingListDetailPath } from '../../constants/routes';
import { GET_SHOPPING_LISTS_OVERVIEW_QUERY } from '../../gql/shoppingLists';
import useFormat from '../../hooks/use-format';

const ShoppingListsPage = () => {
  const { t } = useTranslation();
  const { formatDate } = useFormat();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data, loading, error, refetch } = useQuery(
    GET_SHOPPING_LISTS_OVERVIEW_QUERY,
    { fetchPolicy: 'cache-and-network' }
  );

  const lists = data?.getShoppingLists || [];

  if (loading && !data) {
    return (
      <Block
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="320px"
        testid="shopping-lists-loading"
      >
        <Spinner />
      </Block>
    );
  }

  if (error) {
    return (
      <Block padding="scale800" testid="shopping-lists-error">
        <ParagraphSmall color="negative">
          {t('shoppingLists.overview.loadFailed', { message: error.message })}
        </ParagraphSmall>
      </Block>
    );
  }

  return (
    <Block padding="scale800" testid="shopping-lists-page">
      <Block
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        marginBottom="scale600"
        flexWrap
      >
        <LabelLarge>{t('shoppingLists.title')}</LabelLarge>
        <Button
          size={SIZE.compact}
          shape={SHAPE.pill}
          onClick={() => setCreateOpen(true)}
          startEnhancer={() => <Plus size={18} />}
        >
          {t('shoppingLists.overview.new')}
        </Button>
      </Block>

      <ParagraphSmall marginBottom="scale600" color="contentSecondary">
        {t('shoppingLists.overview.intro')}
      </ParagraphSmall>

      <Block
        display="grid"
        gridTemplateColumns="repeat(auto-fill, minmax(260px, 1fr))"
        gridGap="scale600"
      >
        {lists.map(list => (
          <Card key={list.id}>
            <StyledBody>
              <Block marginBottom="scale400">
                <ParagraphSmall>
                  <strong>{list.name}</strong>
                </ParagraphSmall>
                <ParagraphSmall color="contentSecondary">
                  {t('shoppingLists.overview.updated', { date: formatDate(list.updatedAt) })}
                </ParagraphSmall>
              </Block>
              <Block
                display="flex" gridGap="scale300"
                flexWrap>
                <Button
                  size={SIZE.compact}
                  onClick={() => navigate(shoppingListDetailPath(list.id))}
                >
                  {t('shoppingLists.overview.open')}
                </Button>
                <Button
                  size={SIZE.compact}
                  kind="secondary"
                  onClick={() => setDeleteTarget(list)}
                >
                  {t('shoppingLists.overview.delete')}
                </Button>
              </Block>
            </StyledBody>
          </Card>
        ))}
      </Block>

      {lists.length === 0 && (
        <ParagraphSmall color="contentSecondary">
          {t('shoppingLists.overview.empty')}
        </ParagraphSmall>
      )}

      <CreateShoppingListModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        refetch={refetch}
        onCreated={id => navigate(shoppingListDetailPath(id))}
      />
      <DeleteShoppingListDialog
        list={deleteTarget}
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        refetch={refetch}
      />
    </Block>
  );
};

export default ShoppingListsPage;
