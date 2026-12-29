export const ADJUST_INVENTORY_REASON = {
  CONSUMPTION: 'CONSUMPTION',
  MANUAL_ADJUST: 'MANUAL_ADJUST',
};

export const getInventoryReasonLabelKey = reason => `inventory.reasons.${reason}`;

export const ADJUST_INVENTORY_REASON_OPTIONS = [{ id: ADJUST_INVENTORY_REASON.CONSUMPTION, labelKey: getInventoryReasonLabelKey(ADJUST_INVENTORY_REASON.CONSUMPTION) }, { id: ADJUST_INVENTORY_REASON.MANUAL_ADJUST, labelKey: getInventoryReasonLabelKey(ADJUST_INVENTORY_REASON.MANUAL_ADJUST) }];
