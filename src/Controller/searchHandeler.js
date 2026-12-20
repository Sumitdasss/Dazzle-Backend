import Product from "../Model/Product.model.js";
import {
  MainCategory,
  SubCategory,
  ChildCategory,
  SubChildCategory,
} from "../Model/Categori.model.js";
import { getProductCache, setProductCache } from "../Utils/productCache.js";

/* =====================================================
   SMART PRODUCT SEARCH

   GET /search/smart?search=apple phone&limit=24

   How it works
   1. The query is cleaned and split into "units". Known phrases
      ("power bank", "graphics card") stay together as one unit.
   2. Every unit is expanded with synonyms (earphone -> earbuds,
      airpods, headphone ...) and small spelling mistakes are fixed
      from the real brand / category names ("aple" -> "apple").
   3. A unit matches a product when it appears in the name, brand,
      SKU, slug, descriptions, key features, specifications, variants
      or in ANY of the product's category names (main, sub, child,
      sub-child, additional). So "earphone" finds everything inside
      an Earbuds category even if the word is not in the product name.
   4. Two queries run at the same time with Promise.all:
        strict = every unit must match   (best results)
        loose  = any unit may match      (related results)
   5. All candidates are scored in JS (name > brand > category >
      features > specs > description) and sorted by relevance.
===================================================== */

/* =====================================================
   CONFIG  (edit these lists freely)
===================================================== */

const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 48;
const MAX_UNITS = 8;
const STRICT_CANDIDATES = 120;
const LOOSE_CANDIDATES = 200;
const META_TTL = 5 * 60 * 1000;

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "for", "with", "in", "on", "to",
  "buy", "price", "prices", "best", "new", "bd", "bangladesh", "online",
  "original", "official", "cheap", "shop", "store", "please", "show",
  "me", "item", "items", "product", "products",
]);

// Words that mean the same thing. Bangla words are supported too.
const SYNONYM_GROUPS = [
  [
    "earphone", "earphones", "earbud", "earbuds", "ear phone", "ear buds",
    "airpods", "airpod", "headphone", "headphones", "head phone", "headset",
    "headsets", "neckband", "tws", "handsfree", "hands free", "buds",
    "ইয়ারফোন", "ইয়ারবাড", "ইয়ারবাডস", "হেডফোন", "হেডসেট",
  ],
  [
    "powerbank", "power bank", "power banks", "powerbanks",
    "portable charger", "পাওয়ার ব্যাংক", "পাওয়ারব্যাংক", "পাওয়ার ব্যাঙ্ক",
  ],
  [
    "gpu", "graphics card", "graphic card", "video card", "vga", "graphics",
    "ভিজিএ", "গ্রাফিক্স কার্ড",
  ],
  ["monitor", "monitors", "led monitor", "মনিটর"],
  [
    "pc", "computer", "computers", "desktop", "desktop pc",
    "কম্পিউটার", "ডেস্কটপ", "পিসি",
  ],
  [
    "phone", "phones", "smartphone", "smartphones", "mobile", "mobiles",
    "mobile phone", "cellphone", "cell phone", "handset",
    "ফোন", "মোবাইল", "স্মার্টফোন",
  ],
  ["laptop", "laptops", "notebook", "notebooks", "ল্যাপটপ"],
  ["tablet", "tablets", "tab", "ipad", "ট্যাবলেট"],
  [
    "smartwatch", "smart watch", "watch", "watches", "wearable",
    "স্মার্টওয়াচ", "ঘড়ি",
  ],
  [
    "charger", "chargers", "adapter", "adaptor", "power adapter",
    "fast charger", "চার্জার",
  ],
  ["cable", "cables", "usb cable", "ক্যাবল"],
  [
    "speaker", "speakers", "soundbar", "sound bar", "bluetooth speaker",
    "স্পিকার",
  ],
  ["keyboard", "keyboards", "কিবোর্ড"],
  ["mouse", "mice", "মাউস"],
  ["camera", "cameras", "webcam", "action camera", "ক্যামেরা"],
  ["ssd", "hard disk", "harddisk", "hdd", "ssd drive"],
  ["gamepad", "controller", "joystick", "gaming controller"],
  ["case", "cover", "back cover", "casing", "কভার"],
  ["screen protector", "tempered glass", "protector"],
  ["router", "wifi router", "modem", "রাউটার"],
];

// Fields searched directly on the product document
const SEARCH_FIELDS = [
  "name",
  "brand",
  "brandSlug",
  "sku",
  "slug",
  "shortDescription",
  "keyFeatures",
  "specifications.value",
  "specifications.key",
  "variants.variantName",
  "variants.region",
  "variants.sku",
  "description",
];

// Relevance weight of each place a word can be found
const FIELD_WEIGHTS = [
  ["sku", 14],
  ["name", 10],
  ["brand", 9],
  ["categories", 8],
  ["keyFeatures", 5],
  ["specs", 4],
  ["shortDescription", 3],
  ["variants", 2.5],
  ["slug", 2],
  ["description", 1],
];

/* =====================================================
   TEXT HELPERS
===================================================== */

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeText = (value) =>
  String(value ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");

const uniq = (items) => [...new Set(items.filter(Boolean))];

const stripHtml = (value) =>
  String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");

const toText = (value) =>
  Array.isArray(value)
    ? value.filter(Boolean).join(" | ")
    : value == null
      ? ""
      : String(value);

const GROUPS = SYNONYM_GROUPS.map((group) =>
  uniq(group.map(normalizeText))
);

const TERM_TO_GROUP = new Map();
GROUPS.forEach((group, index) => {
  group.forEach((term) => {
    if (!TERM_TO_GROUP.has(term)) TERM_TO_GROUP.set(term, index);
  });
});

// "power bank" also matches "powerbank" and "power-bank"
const termPattern = (term) =>
  escapeRegex(term).replace(/ /g, "[\\s\\-_]*");

const BOUNDARY = "(^|[^a-zA-Z0-9])";

const buildSource = (terms) =>
  `${BOUNDARY}(?:${terms.map(termPattern).join("|")})`;

const buildExactSource = (terms) =>
  `${BOUNDARY}(?:${terms.map(termPattern).join("|")})($|[^a-zA-Z0-9])`;

const singularForms = (word) =>
  word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
    ? [word.slice(0, -1)]
    : [];

const levenshtein = (a, b, max) => {
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;

    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost
      );
      current[j] = value;
      if (value < rowMin) rowMin = value;
    }

    if (rowMin > max) return max + 1;
    previous = current;
  }

  return previous[b.length];
};

/* =====================================================
   QUERY -> UNITS
===================================================== */

const buildUnits = (query) => {
  const words = normalizeText(query).split(" ").filter(Boolean);
  const units = [];
  let i = 0;

  while (i < words.length) {
    let matched = null;

    // longest known phrase first (up to 3 words)
    for (let n = Math.min(3, words.length - i); n >= 1; n--) {
      const phrase = words.slice(i, i + n).join(" ");

      if (TERM_TO_GROUP.has(phrase)) {
        matched = { phrase, n, group: TERM_TO_GROUP.get(phrase) };
        break;
      }
    }

    if (matched) {
      units.push({ text: matched.phrase, group: matched.group });
      i += matched.n;
      continue;
    }

    const word = words[i];
    i += 1;

    if (STOPWORDS.has(word)) continue;
    if (word.length < 2 && !/\d/.test(word)) continue;

    units.push({ text: word, group: null });
  }

  return units.slice(0, MAX_UNITS);
};

const finalizeUnit = (unit, extraTerms = []) => {
  const literal = uniq([
    unit.text,
    ...singularForms(unit.text),
    ...extraTerms,
  ]);

  const synonyms = unit.group !== null ? GROUPS[unit.group] : [];
  const all = uniq([...literal, ...synonyms]);

  return {
    ...unit,
    terms: all,
    source: buildSource(all),
    re: new RegExp(buildSource(all), "i"),
    literalRe: new RegExp(buildSource(literal), "i"),
    exactLiteralRe: new RegExp(buildExactSource(literal), "i"),
  };
};

/* =====================================================
   CATEGORY + BRAND DATA (cached in memory)
===================================================== */

let metaCache = null;
let metaTime = 0;
let metaPromise = null;

const loadMeta = async () => {
  if (metaCache && Date.now() - metaTime < META_TTL) return metaCache;

  if (!metaPromise) {
    metaPromise = (async () => {
      const active = { isActive: { $ne: false } };
      const pick = (model) =>
        model.find(active).select("name slug").lean();

      const [mains, subs, children, subChildren, brands] =
        await Promise.all([
          pick(MainCategory),
          pick(SubCategory),
          pick(ChildCategory),
          pick(SubChildCategory),
          Product.distinct("brand", active),
        ]);

      const categories = [
        ...mains.map((c) => ({ ...c, level: "main" })),
        ...subs.map((c) => ({ ...c, level: "sub" })),
        ...children.map((c) => ({ ...c, level: "child" })),
        ...subChildren.map((c) => ({ ...c, level: "subChild" })),
      ].map((c) => ({
        id: c._id,
        key: String(c._id),
        name: c.name || "",
        slug: c.slug || "",
        level: c.level,
      }));

      const catMap = new Map(categories.map((c) => [c.key, c]));

      // words used to repair spelling mistakes
      const vocab = new Set();
      const addWords = (text) =>
        normalizeText(text)
          .split(" ")
          .forEach((word) => {
            if (word.length >= 4 && /^[a-z]+$/.test(word)) vocab.add(word);
          });

      brands.forEach(addWords);
      categories.forEach((c) => addWords(c.name));
      GROUPS.flat().forEach(addWords);

      metaCache = { categories, catMap, vocab: [...vocab] };
      metaTime = Date.now();

      return metaCache;
    })().finally(() => {
      metaPromise = null;
    });
  }

  return metaPromise;
};

const fuzzyMatch = (word, vocab) => {
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return null;
  if (vocab.some((entry) => entry.startsWith(word))) return null;

  const max = word.length <= 5 ? 1 : 2;
  let best = null;
  let bestDistance = max + 1;

  for (const entry of vocab) {
    const distance = levenshtein(word, entry, max);

    if (distance < bestDistance) {
      bestDistance = distance;
      best = entry;
    }
  }

  return best;
};

/* =====================================================
   MONGO CONDITIONS
===================================================== */

const unitCondition = (unit) => {
  const regex = { $regex: unit.source, $options: "i" };
  const or = SEARCH_FIELDS.map((field) => ({ [field]: regex }));

  const { main, sub, child, subChild } = unit.categoryIds;

  if (main.length) {
    or.push({ category: { $in: main } });
    or.push({ additionalCategories: { $in: main } });
  }
  if (sub.length) or.push({ subCategory: { $in: sub } });
  if (child.length) or.push({ childCategory: { $in: child } });
  if (subChild.length) or.push({ subChildCategory: { $in: subChild } });

  return { $or: or };
};

const PROJECT = {
  name: 1,
  slug: 1,
  brand: 1,
  sku: 1,
  price: 1,
  discountPrice: 1,
  stock: 1,
  rating: 1,
  createdAt: 1,
  isFeatured: 1,
  isBestSeller: 1,
  shortDescription: 1,
  keyFeatures: 1,
  category: 1,
  subCategory: 1,
  childCategory: 1,
  subChildCategory: 1,
  additionalCategories: 1,
  "specifications.key": 1,
  "specifications.value": 1,
  "variants.variantName": 1,
  "variants.region": 1,
  "variants.sku": 1,
  "variants.stock": 1,
  images: { $slice: ["$images", 1] },
  description: {
    $substrCP: [{ $ifNull: ["$description", ""] }, 0, 600],
  },
};

const fetchCandidates = (match, cap) =>
  Product.aggregate([
    { $match: { isActive: { $ne: false }, ...match } },
    { $sort: { createdAt: -1 } },
    { $limit: cap },
    { $project: PROJECT },
  ]);

/* =====================================================
   SCORING
===================================================== */

const prepareFields = (product, catMap) => {
  const ids = [
    product.category,
    product.subCategory,
    product.childCategory,
    product.subChildCategory,
    ...(product.additionalCategories || []),
  ]
    .filter(Boolean)
    .map(String);

  const names = ids
    .map((id) => catMap.get(id)?.name)
    .filter(Boolean);

  return {
    sku: toText(product.sku),
    name: toText(product.name),
    brand: toText(product.brand),
    categories: names.join(" | "),
    keyFeatures: toText(product.keyFeatures),
    specs: (product.specifications || [])
      .map((spec) => `${spec.key || ""} ${spec.value || ""}`)
      .join(" | "),
    shortDescription: toText(product.shortDescription),
    variants: (product.variants || [])
      .map(
        (variant) =>
          `${variant.variantName || ""} ${variant.region || ""} ${
            variant.sku || ""
          }`
      )
      .join(" | "),
    slug: String(product.slug || "").replace(/-/g, " "),
    description: stripHtml(product.description),
  };
};

const scoreUnit = (unit, fields) => {
  let best = 0;
  let hits = 0;

  for (const [key, weight] of FIELD_WEIGHTS) {
    const text = fields[key];
    if (!text) continue;

    let score;

    if (unit.literalRe.test(text)) {
      score = weight;
    } else if (unit.re.test(text)) {
      score = weight * 0.75; // matched only through a synonym
    } else {
      continue;
    }

    // whole word in the product name is the strongest signal
    if (key === "name" && unit.exactLiteralRe.test(text)) {
      score = Math.max(score, 12);
    }

    hits += 1;
    best = Math.max(best, score);
  }

  return hits
    ? { score: best + Math.min(hits - 1, 3) * 0.5, hit: true }
    : { score: 0, hit: false };
};

const totalStock = (product) => {
  const variants = product.variants || [];

  return variants.length
    ? variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
    : Number(product.stock) || 0;
};

const scoreProduct = (product, units, catMap, normalizedQuery) => {
  const fields = prepareFields(product, catMap);

  let total = 0;
  let matched = 0;

  for (const unit of units) {
    const result = scoreUnit(unit, fields);
    total += result.score;
    if (result.hit) matched += 1;
  }

  // matched in the database but only deep inside a long description
  if (matched === 0) return { score: 0.5, matched: 0 };

  if (matched === units.length) {
    total += 30;
    if (units.length > 1) total += 10;
  }

  const name = normalizeText(product.name);

  if (name.includes(normalizedQuery)) total += 20;
  if (name.startsWith(normalizedQuery)) total += 10;

  if (totalStock(product) > 0) total += 2;
  if (product.isBestSeller || product.isFeatured) total += 1;

  return { score: total, matched };
};

/* =====================================================
   HANDLER
===================================================== */

const emptyResponse = (query) => ({
  success: true,
  query,
  count: 0,
  total: 0,
  products: [],
  matchedCategories: [],
  didYouMean: null,
});

export const searchProducts = async (req, res) => {
  try {
    const raw = String(req.query.search ?? req.query.q ?? "").slice(0, 100);
    const normalizedQuery = normalizeText(raw);

    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, Number.parseInt(req.query.limit, 10) || DEFAULT_LIMIT)
    );

    if (normalizedQuery.length < 2) {
      return res.status(200).json(emptyResponse(raw));
    }

    const cacheKey = `products:search:v3:${limit}:${encodeURIComponent(
      normalizedQuery
    )}`;

    const cached = await getProductCache(cacheKey);

    if (cached !== null) {
      res.set("X-Cache", "HIT");
      return res.status(200).json(cached);
    }

    const meta = await loadMeta();

    const baseUnits = buildUnits(raw);

    if (!baseUnits.length) {
      return res.status(200).json(emptyResponse(raw));
    }

    // spelling repair + synonym expansion + matching categories
    const corrections = [];

    const units = baseUnits.map((base) => {
      const extra = [];

      if (base.group === null) {
        const fixed = fuzzyMatch(base.text, meta.vocab);

        if (fixed) {
          extra.push(fixed);
          corrections.push([base.text, fixed]);
        }
      }

      const unit = finalizeUnit(base, extra);

      const categoryIds = { main: [], sub: [], child: [], subChild: [] };
      const matchedCategories = [];

      for (const category of meta.categories) {
        const haystack = `${category.name} ${category.slug.replace(
          /-/g,
          " "
        )}`;

        if (unit.re.test(haystack)) {
          categoryIds[category.level].push(category.id);
          matchedCategories.push(category);
        }
      }

      return { ...unit, categoryIds, matchedCategories };
    });

    const conditions = units.map(unitCondition);

    // strict (all words) and loose (any word) run at the same time
    const [strict, loose] = await Promise.all([
      fetchCandidates({ $and: conditions }, STRICT_CANDIDATES),
      units.length > 1
        ? fetchCandidates({ $or: conditions }, LOOSE_CANDIDATES)
        : Promise.resolve([]),
    ]);

    const candidates = new Map();

    for (const product of [...strict, ...loose]) {
      candidates.set(String(product._id), product);
    }

    const ranked = [...candidates.values()]
      .map((product) => ({
        product,
        ...scoreProduct(product, units, meta.catMap, normalizedQuery),
      }))
      .sort(
        (a, b) =>
          b.score - a.score ||
          new Date(b.product.createdAt || 0) -
            new Date(a.product.createdAt || 0)
      );

    const top = ranked.slice(0, limit);

    // category chips: only categories that really have results
    const categoryCount = new Map();

    for (const { product } of ranked) {
      const ids = [
        product.category,
        product.subCategory,
        product.childCategory,
        product.subChildCategory,
        ...(product.additionalCategories || []),
      ]
        .filter(Boolean)
        .map(String);

      for (const id of new Set(ids)) {
        categoryCount.set(id, (categoryCount.get(id) || 0) + 1);
      }
    }

    const matchedCategories = uniq(
      units.flatMap((unit) => unit.matchedCategories.map((c) => c.key))
    )
      .map((key) => ({
        ...meta.catMap.get(key),
        count: categoryCount.get(key) || 0,
      }))
      .filter((category) => category.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map(({ name, slug, level, count }) => ({
        name,
        slug,
        level,
        count,
      }));

    const name = (id) => meta.catMap.get(String(id))?.name || "";

    const products = top.map(({ product }) => ({
      _id: product._id,
      name: product.name,
      slug: product.slug,
      brand: product.brand || "",
      price: product.price,
      discountPrice: product.discountPrice ?? null,
      stock: totalStock(product),
      images: product.images || [],
      category: product.category,
      categoryName: name(product.category),
      subCategoryName: name(product.subCategory),
    }));

    const didYouMean = corrections.length
      ? normalizedQuery
          .split(" ")
          .map((word) => {
            const fix = corrections.find(([from]) => from === word);
            return fix ? fix[1] : word;
          })
          .join(" ")
      : null;

    const response = {
      success: true,
      query: raw,
      count: products.length,
      total: ranked.length,
      products,
      matchedCategories,
      didYouMean,
    };

    await setProductCache(cacheKey, response);
    res.set("X-Cache", "MISS");

    return res.status(200).json(response);
  } catch (error) {
    console.error("SMART SEARCH ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Search failed",
    });
  }
};

// exported only so the logic can be unit-tested without a database
export const searchInternals = {
  buildUnits,
  finalizeUnit,
  scoreProduct,
  fuzzyMatch,
  normalizeText,
  unitCondition,
};