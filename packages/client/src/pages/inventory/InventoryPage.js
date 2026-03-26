import React from 'react';
import { Block } from 'baseui/block';
import { HeadingLarge, ParagraphMedium } from 'baseui/typography';

const InventoryPage = () => (
  <Block padding="scale800" testid="inventory-page">
    <HeadingLarge marginBottom="scale500">Inventory</HeadingLarge>
    <ParagraphMedium color="contentSecondary">
      Stock levels and movements will appear here (Phase 5).
    </ParagraphMedium>
  </Block>
);

export default InventoryPage;
