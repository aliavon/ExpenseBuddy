import React from 'react';
import { Block } from 'baseui/block';
import { HeadingLarge, ParagraphMedium } from 'baseui/typography';

const ShoppingListsPage = () => (
  <Block padding="scale800" testid="shopping-lists-page">
    <HeadingLarge marginBottom="scale500">Shopping lists</HeadingLarge>
    <ParagraphMedium color="contentSecondary">
      Your family shopping lists will appear here (Phase 5).
    </ParagraphMedium>
  </Block>
);

export default ShoppingListsPage;
