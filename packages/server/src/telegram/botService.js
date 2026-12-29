const mongoose = require("mongoose");
const { Purchase, Item, FamilyIncome } = require("../database/schemas");
const ERROR_CODES = require("../constants/errorCodes");
const { TelegramLinkError } = require("./errors");
const { resolveActor, requireFamilyActor } = require("./actor");
const { createPurchases } = require("../services/purchaseService");
const { snapshotRanges, dayRange } = require("./dateRanges");

const PAGE_SIZE = 6;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FALLBACK_UNITS = ["pcs", "kg", "l", "g", "ml"];

async function sumAmount(Model, familyId, range, field) {
  const [row] = await Model.aggregate([
    {
      $match: {
        familyId,
        date: { $gte: range.start, $lte: range.end },
      },
    },
    { $group: { _id: null, total: { $sum: `$${field}` } } },
  ]);
  return row?.total || 0;
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

async function getHome({ chatId }) {
  const actor = await resolveActor(chatId);
  const ranges = snapshotRanges(new Date(), actor.timeZone);
  if (!actor.familyId) {
    return {
      todayTotal: 0,
      thisMonthTotal: 0,
      lastMonthTotal: 0,
      todayIso: ranges.todayIso,
      yesterdayIso: ranges.yesterdayIso,
      currency: "zł",
      hasFamily: false,
    };
  }

  const [todayTotal, thisMonthTotal, lastMonthTotal] = await Promise.all([
    sumAmount(Purchase, actor.familyId, ranges.today, "price"),
    sumAmount(Purchase, actor.familyId, ranges.thisMonth, "price"),
    sumAmount(Purchase, actor.familyId, ranges.lastMonth, "price"),
  ]);

  return {
    todayTotal: roundMoney(todayTotal),
    thisMonthTotal: roundMoney(thisMonthTotal),
    lastMonthTotal: roundMoney(lastMonthTotal),
    todayIso: ranges.todayIso,
    yesterdayIso: ranges.yesterdayIso,
    currency: "zł",
    hasFamily: true,
  };
}

async function getSummary({ chatId }) {
  const actor = requireFamilyActor(await resolveActor(chatId));
  const ranges = snapshotRanges(new Date(), actor.timeZone);

  const recentDocs = await Purchase.find({ familyId: actor.familyId })
    .sort({ date: -1 })
    .limit(5)
    .lean();
  // populate() would run Item.find without the family filter, which the tenant scope refuses
  const recentItems = await Item.find({
    _id: { $in: recentDocs.map((purchase) => purchase.itemId) },
    familyId: actor.familyId,
  })
    .select("name")
    .lean();
  const nameById = new Map(
    recentItems.map((item) => [String(item._id), item.name])
  );

  const recent = recentDocs.map((purchase) => ({
    name: nameById.get(String(purchase.itemId)) || "Unknown",
    quantity: purchase.quantity,
    unit: purchase.unit,
    price: roundMoney(purchase.price),
    date: purchase.date,
  }));

  const categoryRows = await Purchase.aggregate([
    {
      $match: {
        familyId: actor.familyId,
        date: { $gte: ranges.thisMonth.start, $lte: ranges.thisMonth.end },
      },
    },
    {
      $lookup: {
        from: Item.collection.collectionName,
        localField: "itemId",
        foreignField: "_id",
        as: "item",
      },
    },
    { $unwind: { path: "$item", preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: { $ifNull: ["$item.category", ""] },
        total: { $sum: "$price" },
      },
    },
    { $sort: { total: -1 } },
    { $limit: 8 },
  ]);

  return {
    currency: "zł",
    recent,
    categories: categoryRows
      .filter((row) => row._id && String(row._id).trim() !== "")
      .map((row) => ({ name: row._id, total: roundMoney(row.total) })),
  };
}

async function getIncome({ chatId }) {
  const actor = requireFamilyActor(await resolveActor(chatId));
  const ranges = snapshotRanges(new Date(), actor.timeZone);
  const [thisMonth, lastMonth] = await Promise.all([
    sumAmount(FamilyIncome, actor.familyId, ranges.thisMonth, "amount"),
    sumAmount(FamilyIncome, actor.familyId, ranges.lastMonth, "amount"),
  ]);
  return {
    thisMonth: roundMoney(thisMonth),
    lastMonth: roundMoney(lastMonth),
    currency: "zł",
  };
}

function pageSlice(list, page, pageSize = PAGE_SIZE) {
  const safePage = Math.max(0, Number(page) || 0);
  const start = safePage * pageSize;
  const items = list.slice(start, start + pageSize);
  return {
    items,
    page: safePage,
    hasMore: start + items.length < list.length,
    hasPrev: safePage > 0,
  };
}

async function getCategories({ chatId, page = 0 }) {
  const actor = requireFamilyActor(await resolveActor(chatId));
  const [allCategories, counts] = await Promise.all([
    Item.distinct("category", { familyId: actor.familyId }),
    Purchase.aggregate([
      { $match: { familyId: actor.familyId } },
      {
        $lookup: {
          from: Item.collection.collectionName,
          localField: "itemId",
          foreignField: "_id",
          as: "item",
        },
      },
      { $unwind: { path: "$item", preserveNullAndEmptyArrays: false } },
      { $group: { _id: "$item.category", count: { $sum: 1 } } },
    ]),
  ]);
  const countMap = Object.fromEntries(
    counts.map((row) => [row._id, row.count])
  );
  const categories = allCategories
    .filter((category) => category && String(category).trim() !== "")
    .sort((a, b) => {
      const diff = (countMap[b] || 0) - (countMap[a] || 0);
      return diff !== 0 ? diff : a.localeCompare(b);
    });
  return pageSlice(categories, page);
}

async function getItemsPage({ chatId, category, page = 0 }) {
  const actor = requireFamilyActor(await resolveActor(chatId));
  if (!category || !String(category).trim()) {
    throw new TelegramLinkError(
      ERROR_CODES.VALIDATION_ERROR,
      "Category is required",
      { httpStatus: 400 }
    );
  }
  const items = await Item.find({
    familyId: actor.familyId,
    category: String(category).trim(),
  })
    .sort({ name: 1 })
    .lean();
  const mapped = items.map((item) => ({
    id: String(item._id),
    name: item.name,
  }));
  return pageSlice(mapped, page);
}

async function getUnits({ chatId }) {
  const actor = requireFamilyActor(await resolveActor(chatId));
  const units = (
    await Purchase.distinct("unit", { familyId: actor.familyId })
  ).filter((unit) => unit && String(unit).trim() !== "");
  const unique = [
    ...new Set([
      ...FALLBACK_UNITS,
      ...units.map((unit) => String(unit).trim()),
    ]),
  ];
  return { units: unique };
}

async function findOrCreateItem({ chatId, name, category }) {
  const actor = requireFamilyActor(await resolveActor(chatId));
  const trimmedName = String(name || "").trim();
  const trimmedCategory = String(category || "").trim();
  if (!trimmedName || !trimmedCategory) {
    throw new TelegramLinkError(
      ERROR_CODES.VALIDATION_ERROR,
      "Item name and category are required",
      { httpStatus: 400 }
    );
  }

  const existing = await Item.findOne({
    familyId: actor.familyId,
    name: trimmedName,
  });
  if (existing) {
    return {
      id: String(existing._id),
      name: existing.name,
      category: existing.category,
      existing: true,
    };
  }

  const created = await Item.create({
    name: trimmedName,
    category: trimmedCategory,
    familyId: actor.familyId,
  });
  return {
    id: String(created._id),
    name: created.name,
    category: created.category,
    existing: false,
  };
}

function parseIsoDate(value, timeZone) {
  const iso = String(value || "").trim();
  if (!DATE_PATTERN.test(iso)) {
    throw new TelegramLinkError(
      ERROR_CODES.VALIDATION_ERROR,
      "Date must be YYYY-MM-DD",
      { httpStatus: 400 }
    );
  }
  const range = dayRange(iso, timeZone);
  return new Date(range.start.getTime() + 12 * 60 * 60 * 1000);
}

async function createPurchase({
  chatId,
  itemId,
  quantity,
  unit,
  price,
  date,
  note,
}) {
  const actor = requireFamilyActor(await resolveActor(chatId));
  if (!mongoose.Types.ObjectId.isValid(itemId)) {
    throw new TelegramLinkError(ERROR_CODES.VALIDATION_ERROR, "Invalid item", {
      httpStatus: 400,
    });
  }
  const qty = Number(quantity);
  const total = Number(price);
  const trimmedUnit = String(unit || "").trim();
  if (!(qty > 0) || !(total > 0) || !trimmedUnit) {
    throw new TelegramLinkError(
      ERROR_CODES.VALIDATION_ERROR,
      "Quantity, unit and total price are required",
      { httpStatus: 400 }
    );
  }

  const item = await Item.findOne({
    _id: itemId,
    familyId: actor.familyId,
  });
  if (!item) {
    throw new TelegramLinkError(ERROR_CODES.ITEM_NOT_FOUND, "Item not found", {
      httpStatus: 404,
    });
  }

  const purchaseDate = parseIsoDate(date, actor.timeZone);
  // A purchase from chat is stock coming in, like a purchase from the app with "add to
  // inventory" ticked.
  const {
    purchases: [created],
    outcomes: [outcome],
  } = await createPurchases({
    familyId: actor.familyId,
    userId: actor.user._id,
    onInventoryError: "collect",
    purchases: [
      {
        itemId: item._id,
        quantity: qty,
        unit: trimmedUnit,
        price: roundMoney(total),
        discount: 0,
        date: purchaseDate,
        note: String(note || "").trim(),
        applyToInventory: true,
      },
    ],
  });

  return {
    id: String(created._id),
    itemName: item.name,
    category: item.category,
    quantity: created.quantity,
    unit: created.unit,
    price: created.price,
    date,
    note: created.note,
    inventoryApplied: outcome.applied,
    ...(outcome.error ? { inventoryError: outcome.error.message } : {}),
  };
}

module.exports = {
  PAGE_SIZE,
  getHome,
  getSummary,
  getIncome,
  getCategories,
  getItemsPage,
  getUnits,
  findOrCreateItem,
  createPurchase,
};
