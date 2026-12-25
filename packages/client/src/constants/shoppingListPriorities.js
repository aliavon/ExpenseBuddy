export const SHOPPING_LIST_PRIORITY = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
};

// Translation key of the display label for a priority code
export const getPriorityLabelKey = priority => `shoppingLists.priorities.${priority}`;

// `id` is the code sent to the server; labels are translated where the options are rendered
export const SHOPPING_LIST_PRIORITY_OPTIONS = [{ id: SHOPPING_LIST_PRIORITY.LOW, labelKey: getPriorityLabelKey(SHOPPING_LIST_PRIORITY.LOW) }, { id: SHOPPING_LIST_PRIORITY.MEDIUM, labelKey: getPriorityLabelKey(SHOPPING_LIST_PRIORITY.MEDIUM) }, { id: SHOPPING_LIST_PRIORITY.HIGH, labelKey: getPriorityLabelKey(SHOPPING_LIST_PRIORITY.HIGH) }];
