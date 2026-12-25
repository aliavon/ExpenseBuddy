export const ADJUST_INVENTORY_REASON = {
  CONSUMPTION: 'CONSUMPTION',
  MANUAL_ADJUST: 'MANUAL_ADJUST',
};

// Translation key of the display label for a movement reason code
export const getInventoryReasonLabelKey = reason => `inventory.reasons.${reason}`;

// `id` is the code sent to the server; labels are translated where the options are rendered
export const ADJUST_INVENTORY_REASON_OPTIONS = [{ id: ADJUST_INVENTORY_REASON.CONSUMPTION, labelKey: getInventoryReasonLabelKey(ADJUST_INVENTORY_REASON.CONSUMPTION) }, { id: ADJUST_INVENTORY_REASON.MANUAL_ADJUST, labelKey: getInventoryReasonLabelKey(ADJUST_INVENTORY_REASON.MANUAL_ADJUST) }];
