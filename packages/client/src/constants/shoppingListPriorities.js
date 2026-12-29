export const SHOPPING_LIST_PRIORITY = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
};

export const getPriorityLabelKey = priority => `shoppingLists.priorities.${priority}`;

export const SHOPPING_LIST_PRIORITY_OPTIONS = [{ id: SHOPPING_LIST_PRIORITY.LOW, labelKey: getPriorityLabelKey(SHOPPING_LIST_PRIORITY.LOW) }, { id: SHOPPING_LIST_PRIORITY.MEDIUM, labelKey: getPriorityLabelKey(SHOPPING_LIST_PRIORITY.MEDIUM) }, { id: SHOPPING_LIST_PRIORITY.HIGH, labelKey: getPriorityLabelKey(SHOPPING_LIST_PRIORITY.HIGH) }];
