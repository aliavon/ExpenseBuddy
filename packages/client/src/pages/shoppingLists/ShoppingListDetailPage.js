import React from 'react';
import { useParams } from 'react-router-dom';
import { Block } from 'baseui/block';
import { HeadingLarge, ParagraphMedium } from 'baseui/typography';

const ShoppingListDetailPage = () => {
  const { listId } = useParams();

  return (
    <Block padding="scale800" testid="shopping-list-detail-page">
      <HeadingLarge marginBottom="scale500">Shopping list</HeadingLarge>
      <ParagraphMedium color="contentSecondary">
        List ID:
        {' '}
        {listId}
      </ParagraphMedium>
      <ParagraphMedium color="contentSecondary">
        Line items and actions will appear here (Phase 5).
      </ParagraphMedium>
    </Block>
  );
};

export default ShoppingListDetailPage;
