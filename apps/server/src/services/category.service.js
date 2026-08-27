import { CategoryMaster } from '../models/category_master.js';
import { SubcategoryMaster } from '../models/subcategory_master.js';
import { Category } from '../models/category.js';
import { Subcategory } from '../models/subcategory.js';

export { Category, Subcategory };


/**
 * Standard master categories and subcategories catalog definition.
 */
export const MASTER_CATEGORIES = [
  // 10 Expense Categories
  {
    name: 'Food & Beverage',
    type: 'expense',
    icon: '🍔',
    color: '#f97316',
    sortOrder: 1,
    subcategories: [
      'Daily Meals',
      'Restaurants & Cafes',
      'Groceries',
      'Snacks & Coffee',
      'Food Delivery'
    ]
  },
  {
    name: 'Transportation',
    type: 'expense',
    icon: '🚗',
    color: '#0284c7',
    sortOrder: 2,
    subcategories: [
      'Fuel & Gas',
      'Ride-Hailing & Taxis',
      'Public Transit',
      'Parking & Tolls',
      'Vehicle Maintenance'
    ]
  },
  {
    name: 'Bills & Utilities',
    type: 'expense',
    icon: '💡',
    color: '#eab308',
    sortOrder: 3,
    subcategories: [
      'Electricity',
      'Water',
      'Internet & Wi-Fi',
      'Mobile Data & Phone',
      'Rent & Housing Fees'
    ]
  },
  {
    name: 'Shopping & Personal',
    type: 'expense',
    icon: '🛍️',
    color: '#ec4899',
    sortOrder: 4,
    subcategories: [
      'Clothing & Apparel',
      'Electronics & Gadgets',
      'Household Supplies',
      'Personal Care & Cosmetics'
    ]
  },
  {
    name: 'Health & Medical',
    type: 'expense',
    icon: '💊',
    color: '#10b981',
    sortOrder: 5,
    subcategories: [
      'Medicine & Supplements',
      'Doctor & Clinic',
      'Health Insurance',
      'Sports & Fitness'
    ]
  },
  {
    name: 'Entertainment & Leisure',
    type: 'expense',
    icon: '🎬',
    color: '#8b5cf6',
    sortOrder: 6,
    subcategories: [
      'Digital Subscriptions',
      'Cinema, Concerts & Events',
      'Travel & Vacation',
      'Gaming & Hobbies'
    ]
  },
  {
    name: 'Education',
    type: 'expense',
    icon: '📚',
    color: '#06b6d4',
    sortOrder: 7,
    subcategories: [
      'Courses & Certifications',
      'Books & Learning',
      'Tuition & School Fees'
    ]
  },
  {
    name: 'Family & Social',
    type: 'expense',
    icon: '👨👩👧',
    color: '#f43f5e',
    sortOrder: 8,
    subcategories: [
      'Family Support & Allowance',
      'Gifts & Treats',
      'Charity & Donations',
      'Childcare & Baby Care'
    ]
  },
  {
    name: 'Financial & Fees',
    type: 'expense',
    icon: '💳',
    color: '#64748b',
    sortOrder: 9,
    subcategories: [
      'Debt Repayment',
      'Loan Given / Lending',
      'Credit Card Payment',
      'Bank & Transfer Fees',
      'Loan Interest & Fees',
      'Taxes'
    ]
  },
  {
    name: 'Others & Adjustments',
    type: 'expense',
    icon: '🔄',
    color: '#94a3b8',
    sortOrder: 10,
    subcategories: [
      'Untracked Expenses',
      'Lost Money & Cash Discrepancy',
      'General Miscellaneous'
    ]
  },

  // 4 Income Categories
  {
    name: 'Salary & Wages',
    type: 'income',
    icon: '💼',
    color: '#10b981',
    sortOrder: 1,
    subcategories: [
      'Base Salary',
      'Overtime & Allowances',
      'Bonus & Incentives'
    ]
  },
  {
    name: 'Business & Freelance',
    type: 'income',
    icon: '🏪',
    color: '#3b82f6',
    sortOrder: 2,
    subcategories: [
      'Sales & E-commerce',
      'Freelance & Consulting',
      'Commissions & Affiliates'
    ]
  },
  {
    name: 'Investments & Capital',
    type: 'income',
    icon: '📈',
    color: '#8b5cf6',
    sortOrder: 3,
    subcategories: [
      'Dividends',
      'Interest & Yields',
      'Capital Gains',
      'Rental Income',
      'Loan Received / Borrowed',
      'Debt Repayment Received'
    ]
  },
  {
    name: 'Gifts & Other Income',
    type: 'income',
    icon: '🎁',
    color: '#f59e0b',
    sortOrder: 4,
    subcategories: [
      'Untracked Income',
      'Gifts & Grants',
      'Cashbacks & Refunds',
      'Other Income'
    ]
  }
];

/**
 * Creates or seeds a single CategoryMaster record along with its subcategories.
 *
 * @param {Object} categoryDef - Category definition object with subcategory strings.
 * @returns {Promise<{categoryMaster: Object, subcategories: Array<Object>}>} The seeded master records.
 */
async function seedSingleCategoryMasterWithSubcategories(categoryDef) {
  const categoryMaster = await CategoryMaster.findOneAndUpdate(
    { name: categoryDef.name, type: categoryDef.type },
    {
      name: categoryDef.name,
      type: categoryDef.type,
      icon: categoryDef.icon,
      color: categoryDef.color,
      sortOrder: categoryDef.sortOrder
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const subcategoryDocs = [];
  for (let index = 0; index < categoryDef.subcategories.length; index++) {
    const subName = categoryDef.subcategories[index];
    const subDoc = await SubcategoryMaster.findOneAndUpdate(
      { categoryMasterId: categoryMaster._id, name: subName },
      {
        categoryMasterId: categoryMaster._id,
        name: subName,
        sortOrder: index + 1
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    subcategoryDocs.push(subDoc);
  }

  return { categoryMaster, subcategories: subcategoryDocs };
}

/**
 * Idempotent seeder that populates CategoryMaster and SubcategoryMaster if empty.
 *
 * @returns {Promise<{seeded: boolean, count: number}>} Status and count of master categories.
 */
export async function seedMasterCategoriesIfEmpty() {
  const existingCount = await CategoryMaster.countDocuments();
  if (existingCount > 0) {
    return { seeded: false, count: existingCount };
  }

  for (const categoryDef of MASTER_CATEGORIES) {
    await seedSingleCategoryMasterWithSubcategories(categoryDef);
  }

  const newCount = await CategoryMaster.countDocuments();
  return { seeded: true, count: newCount };
}

/**
 * Clones a single master category and its corresponding subcategories for a given user.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @param {Object} masterCategory - CategoryMaster document or lean object.
 * @returns {Promise<Object>} The cloned user category document.
 */
async function cloneSingleCategoryToUser(userId, masterCategory) {
  const userCategory = await Category.create({
    userId,
    categoryMasterId: masterCategory._id,
    name: masterCategory.name,
    type: masterCategory.type,
    icon: masterCategory.icon,
    color: masterCategory.color,
    sortOrder: masterCategory.sortOrder,
    isArchived: false
  });

  const masterSubcategories = await SubcategoryMaster.find({
    categoryMasterId: masterCategory._id
  }).sort({ sortOrder: 1 });

  if (masterSubcategories.length > 0) {
    const userSubcategoryPayloads = masterSubcategories.map((masterSub) => ({
      userId,
      categoryId: userCategory._id,
      subcategoryMasterId: masterSub._id,
      name: masterSub.name,
      icon: masterSub.icon,
      sortOrder: masterSub.sortOrder,
      isArchived: false
    }));

    await Subcategory.insertMany(userSubcategoryPayloads);
  }

  return userCategory;
}

/**
 * Clones all master categories and their corresponding subcategories to Category and Subcategory for a user.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @returns {Promise<Array<Object>>} Array of created user categories.
 */
export async function cloneMasterCategoriesToUser(userId) {
  await seedMasterCategoriesIfEmpty();

  const masterCategories = await CategoryMaster.find().sort({ sortOrder: 1, _id: 1 });
  const userCategories = [];

  for (const masterCategory of masterCategories) {
    const userCat = await cloneSingleCategoryToUser(userId, masterCategory);
    userCategories.push(userCat);
  }

  return userCategories;
}

/**
 * Ensures a user has category entries initialized by cloning master categories if none exist.
 * Idempotently clones any missing master categories for existing users.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @returns {Promise<{initialized: boolean, count: number}>} Status of category initialization.
 */
export async function ensureUserCategories(userId) {
  const existingCount = await Category.countDocuments({ userId, isArchived: { $ne: true } });
  if (existingCount > 0) {
    return { initialized: false, count: existingCount };
  }

  const createdCategories = await cloneMasterCategoriesToUser(userId);
  return { initialized: true, count: createdCategories.length };
}

/**
 * Helper to group subcategory documents by category ID string.
 *
 * @param {Array<Object>} subcategories - List of subcategory documents.
 * @returns {Map<string, Array<Object>>} Map of categoryId string to subcategories array.
 */
function groupSubcategoriesByCategoryId(subcategories) {
  const subcategoryMap = new Map();
  for (const sub of subcategories) {
    const catIdStr = sub.categoryId.toString();
    if (!subcategoryMap.has(catIdStr)) {
      subcategoryMap.set(catIdStr, []);
    }
    subcategoryMap.get(catIdStr).push(sub);
  }
  return subcategoryMap;
}

/**
 * Returns all active categories for the user with nested subcategories.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @returns {Promise<Array<Object>>} Hierarchical array of category objects with subcategories array.
 */
export async function getUserCategoryTree(userId) {
  const categories = await Category.find({
    userId,
    isArchived: { $ne: true }
  })
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  const subcategories = await Subcategory.find({
    userId,
    isArchived: { $ne: true }
  })
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  const subcategoryMap = groupSubcategoriesByCategoryId(subcategories);

  return categories.map((category) => ({
    ...category,
    subcategories: subcategoryMap.get(category._id.toString()) || []
  }));
}
