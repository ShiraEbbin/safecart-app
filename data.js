// סל-בטוח (SafeCart AI) — Product Catalog, Dietary Rules Engine, Profiles & Smart AI Suggestions

const RESTRICTION_CATALOG = [
  { id: 'gluten_free', label: 'ללא גלוטן', short: 'ללא גלוטן', badgeColor: '#2F7D6E', keywords: ['גלוטן', 'חיטה', 'שעורה', 'לתת', 'כוסמין', 'gluten', 'wheat'] },
  { id: 'nut_free', label: 'ללא אגוזים ופיסטוק', short: 'ללא אגוזים', badgeColor: '#DC2626', keywords: ['פיסטוק', 'אגוז', 'אגוזי', 'שקד', 'בוטנים', 'pistachio', 'nuts', 'peanuts'] },
  { id: 'low_sodium', label: 'דל נתרן', short: 'דל נתרן', badgeColor: '#0284C7', keywords: ['נתרן', 'מלח', 'sodium'] },
  { id: 'high_protein', label: 'עתיר חלבון', short: 'עתיר חלבון', badgeColor: '#7C3AED', keywords: ['חלבון', 'protein'] },
  { id: 'lactose_free', label: 'ללא לקטוז', short: 'ללא לקטוז', badgeColor: '#D97706', keywords: ['חלב', 'לקטוז', 'חמאה', 'dairy', 'milk', 'lactose'] },
  { id: 'vegan', label: 'טבעוני', short: 'טבעוני', badgeColor: '#16A34A', keywords: ['חלב', 'דבש', 'ביצים', 'חמאה', 'honey', 'milk'] },
  { id: 'low_sugar', label: 'דל סוכר', short: 'דל סוכר', badgeColor: '#EA580C', keywords: ['סוכר', 'דבש', 'sugar'] },
];

const DEMO_ACCOUNTS = [
  {
    id: 'shira_yonatan',
    displayName: 'שירה ויונתן',
    subtitle: 'פרופיל משפחתי פעיל',
    cartId: 'עגלה 14',
    members: [
      { id: 'shira', name: 'שירה', initial: 'ש', color: '#2F7D6E', summary: 'ללא גלוטן (צליאק)', restrictions: ['gluten_free'] },
      { id: 'yonatan', name: 'יונתן', initial: 'י', color: '#DC2626', summary: 'אלרגיית פיסטוק ואגוזים · אפס סובלנות', restrictions: ['nut_free'] },
    ],
    restrictions: ['gluten_free', 'nut_free'],
    customRestrictions: [],
    shoppingList: [
      { id: 'sl_1', name: 'Crisp Oats', productId: 'crisp_oats', category: 'דגני בוקר', checked: false },
      { id: 'sl_2', name: 'Granola', productId: 'granola', category: 'דגני בוקר', checked: false },
      { id: 'sl_3', name: 'Corn Flakes', productId: 'corn_flakes', category: 'דגני בוקר', checked: false },
      { id: 'sl_4', name: 'חלב 3%', productId: null, category: 'מוצרי חלב', checked: false },
    ],
  },
  {
    id: 'daniel_fitness',
    displayName: 'דניאל',
    subtitle: 'פרופיל כושר ותזונה',
    cartId: 'עגלה 14',
    members: [
      { id: 'daniel', name: 'דניאל', initial: 'ד', color: '#7C3AED', summary: 'עתיר חלבון · דל סוכר', restrictions: ['high_protein', 'low_sugar'] },
    ],
    restrictions: ['high_protein', 'low_sugar'],
    customRestrictions: [],
    shoppingList: [
      { id: 'sl_d1', name: 'Crisp Oats', productId: 'crisp_oats', category: 'דגני בוקר', checked: false },
      { id: 'sl_d2', name: 'Rolled & Classic Oats', productId: 'oats', category: 'דגני בוקר', checked: false },
      { id: 'sl_d3', name: 'Multigrain Cereal', productId: 'multigrain_cereal', category: 'דגני בוקר', checked: false },
    ],
  },
  {
    id: 'noa_heart',
    displayName: 'נועה',
    subtitle: 'פרופיל דל נתרן וללא לקטוז',
    cartId: 'עגלה 14',
    members: [
      { id: 'noa', name: 'נועה', initial: 'נ', color: '#0284C7', summary: 'דל נתרן · ללא לקטוז', restrictions: ['low_sodium', 'lactose_free'] },
    ],
    restrictions: ['low_sodium', 'lactose_free'],
    customRestrictions: [],
    shoppingList: [
      { id: 'sl_n1', name: 'Rice Cakes', productId: 'rice_cakes', category: 'חטיפים ופריכיות', checked: false },
      { id: 'sl_n2', name: 'Crisp Oats', productId: 'crisp_oats', category: 'דגני בוקר', checked: false },
      { id: 'sl_n3', name: 'דפי לזניה', productId: null, category: 'פסטה ואיטלקי', checked: false },
    ],
  },
];

// Reference shelf viewport dimensions from Figma `חלון צילום המדף` (1216 x 680)
const SHELF_VIEWPORT_REF = { width: 1216, height: 680 };

// Product catalog aligned 1:1 with the Figma shelf photo & product cards
const PRODUCTS_CATALOG = {
  corn_flakes: {
    id: 'corn_flakes',
    name: 'CORN FLAKES',
    hebrewName: 'קורנפלקס',
    subtitle: 'קורנפלקס מיובא',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף עליון בצד שמאל',
    shelfLocationDetail: 'האריזות הצהובות בתחילת המדף העליון',
    price: 19.90,
    servingSize: '30 גרם',
    nutrition: { calories: 110, protein: 2, sugar: 3, fat: 0.5, sodium: 185, fiber: 1.5 },
    nutritionLine: '110 קל׳ · 2 גרם חלבון · 3 גרם סוכר · 185 מ״ג נתרן',
    uncertainFor: ['gluten_free', 'nut_free'],
    uncertainReason: 'מידע האלרגנים של המוצר המיובא לא אומת',
    uncertainGuidance: 'בדקו את הרכיבים ואת אזהרות האלרגנים על האריזה לפני שמכניסים לסל.',
    // Revealed when user runs the close-up Ingredient Scanner!
    scannedIngredientsText: 'רכיבים: גריסי תירס (94%), סוכר, מלח ים, ויטמינים (B1, B6, חומצה פולית). מידע על אלרגנים: ללא גלוטן. מיוצר במפעל נקי מאגוזים ובוטנים.',
    scannedAllergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'תירס (94%), סוכר, מלח ים, ויטמינים.',
    cropBox: { x: 79, y: 90, w: 105, h: 149 },
    alternatives: ['crisp_oats', 'rice_cakes'],
  },
  honey_rings: {
    id: 'honey_rings',
    name: 'HONEY RINGS',
    hebrewName: 'טבעות דבש',
    subtitle: 'דגני בוקר מצופים דבש',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף עליון ליד הקורנפלקס',
    shelfLocationDetail: 'האריזות הכתומות בין קורנפלקס ל-Crisp Oats',
    price: 17.50,
    servingSize: '30 גרם',
    nutrition: { calories: 125, protein: 2.5, sugar: 11, fat: 1.5, sodium: 140, fiber: 2 },
    nutritionLine: '125 קל׳ · 2.5 גרם חלבון · 11 גרם סוכר · 140 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: true, animal: true },
    allergenDetails: 'חיטה מלאה (גלוטן), דבש.',
    ingredientsSummary: 'קמח חיטה מלא (גלוטן), קמח שיבולת שועל, סוכר, דבש (6%), מלח.',
    cropBox: { x: 299, y: 96, w: 100, h: 143 },
    alternatives: ['crisp_oats', 'rice_cakes'],
  },
  crisp_oats: {
    id: 'crisp_oats',
    name: 'CRISP OATS',
    hebrewName: 'האריזה הירוקה',
    subtitle: 'דגני שיבולת שועל',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף אחד מעל הגרנולה',
    shelfLocationDetail: 'האריזה הירוקה ליד האריזות הכחולות',
    price: 14.90,
    servingSize: '30 גרם',
    nutrition: { calories: 115, protein: 4, sugar: 3, fat: 2, sodium: 45, fiber: 4.5 },
    nutritionLine: '115 קל׳ · 4 גרם חלבון · 3 גרם סוכר · עשיר בסיבים',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'שיבולת שועל מלאה ללא גלוטן (88%), סיבים תזונתיים, נגיעת סוכר קנים, מלח ים. מפעל נקי מאגוזים.',
    cropBox: { x: 718, y: 96, w: 103, h: 142 },
    alternatives: ['rice_cakes'],
  },
  multigrain_cereal: {
    id: 'multigrain_cereal',
    name: 'MULTIGRAIN CEREAL',
    hebrewName: 'דגני רב-דגנים',
    subtitle: 'פתיתי דגנים מלאים',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף עליון מימין ל-Crisp Oats',
    shelfLocationDetail: 'האריזות הלבנות-בורדו בצד ימין',
    price: 18.90,
    servingSize: '30 גרם',
    nutrition: { calories: 120, protein: 5, sugar: 4, fat: 1.5, sodium: 95, fiber: 5 },
    nutritionLine: '120 קל׳ · 5 גרם חלבון · 4 גרם סוכר · עשיר בסיבים',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'חיטה, שעורה וכוסמין (מכיל גלוטן).',
    ingredientsSummary: 'חיטה מלאה (גלוטן), שעורה, שיבולת שועל, כוסמין, סוכר חום, מלח.',
    cropBox: { x: 825, y: 96, w: 105, h: 143 },
    alternatives: ['crisp_oats', 'rice_cakes'],
  },
  granola: {
    id: 'granola',
    name: 'GRANOLA',
    hebrewName: 'גרנולה טבעית',
    subtitle: 'גרנולה קראנץ׳ טבעית',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף אמצעי',
    shelfLocationDetail: 'שקיות הקראפט החומות ושקיות פירות היער',
    price: 16.90,
    servingSize: '30 גרם',
    nutrition: { calories: 135, protein: 3.5, sugar: 7, fat: 6, sodium: 70, fiber: 3.8 },
    nutritionLine: '135 קל׳ · 3.5 גרם חלבון · 6 גרם שומן · עשיר בסיבים',
    uncertainFor: [],
    allergens: { gluten: true, nuts: true, lactose: false, honey: true, animal: true },
    allergenDetails: 'פיסטוק, אגוזי מלך ובוטנים (וגלוטן).',
    ingredientsSummary: 'שיבולת שועל (גלוטן), פיסטוק קלוי (12%), אגוזי מלך, בוטנים, דבש, שמן חמניות.',
    cropBox: { x: 610, y: 300, w: 90, h: 136 },
    alternatives: ['crisp_oats', 'rice_cakes'],
  },
  oats: {
    id: 'oats',
    name: 'ROLLED & CLASSIC OATS',
    hebrewName: 'שיבולת שועל מלאה',
    subtitle: 'פחיות שיבולת שועל קלאסית וגסה',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף אמצעי בין שקיות הגרנולה',
    shelfLocationDetail: 'פחיות הגליל הלבנות-חומות במרכז המדף',
    price: 12.90,
    servingSize: '30 גרם',
    nutrition: { calories: 112, protein: 5, sugar: 0.5, fat: 2, sodium: 5, fiber: 4 },
    nutritionLine: '112 קל׳ · 5 גרם חלבון · 0.5 גרם סוכר · 5 מ״ג נתרן',
    uncertainFor: ['gluten_free'],
    uncertainReason: 'לא מצוין בחזית האם שיבולת השועל מאושרת ללא גלוטן',
    uncertainGuidance: 'קרבו את גב הפחית לסורק כדי לאמת שאין חשש לזיהום משני מגלוטן.',
    scannedIngredientsText: 'רכיבים: 100% שיבולת שועל מלאה. אזהרת אלרגנים: מיוצר בקו ייצור המעבד חיטה ושעורה — עלול להכיל גלוטן. ללא אגוזים, ללא לקטוז, דל נתרן.',
    scannedAllergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'עלול להכיל עקבות גלוטן (קו ייצור משותף לחיטה).',
    ingredientsSummary: '100% שיבולת שועל מלאה.',
    cropBox: { x: 455, y: 327, w: 76, h: 109 },
    alternatives: ['crisp_oats', 'rice_cakes'],
  },
  rice_cakes: {
    id: 'rice_cakes',
    name: 'RICE CAKES',
    hebrewName: 'פריכיות אורז מלא',
    subtitle: 'פריכיות אורז קלילות וללא גלוטן',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף תחתון בצד שמאל',
    shelfLocationDetail: 'שרוולי הפריכיות השקופים עם תווית ירוקה',
    price: 9.90,
    servingSize: '20 גרם (2 פריכיות)',
    nutrition: { calories: 70, protein: 2, sugar: 0.5, fat: 0.6, sodium: 15, fiber: 1.5 },
    nutritionLine: '70 קל׳ · 2 גרם חלבון · 0.5 גרם סוכר · 15 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'אורז מלא תפוח (99.5%), מלח ים עדין. מפעל נקי מגלוטן, אגוזים ולקטוז.',
    cropBox: { x: 215, y: 496, w: 66, h: 142 },
    alternatives: ['crisp_oats'],
  },
  oat_cookies: {
    id: 'oat_cookies',
    name: 'OAT COOKIES',
    hebrewName: 'עוגיות שיבולת שועל "טבע-טוב"',
    subtitle: 'עוגיות פריכות אפויות',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף תחתון במרכז-ימין',
    shelfLocationDetail: 'הקופסאות החומות עם איור עוגיות עגולות',
    price: 15.90,
    servingSize: '30 גרם (2 עוגיות)',
    nutrition: { calories: 145, protein: 2, sugar: 9, fat: 6.5, sodium: 115, fiber: 2 },
    nutritionLine: '145 קל׳ · 2 גרם חלבון · 9 גרם סוכר · 115 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: true, nuts: true, lactose: true, honey: false, animal: true },
    allergenDetails: 'עדכון מתכון: עלול להכיל פיסטוק, מכיל גלוטן וחמאה (לקטוז).',
    ingredientsSummary: 'קמח חיטה (גלוטן), שיבולת שועל, חמאה (חלב), סוכר חום. עלול להכיל פיסטוק ואגוזים.',
    cropBox: { x: 610, y: 516, w: 130, h: 122 },
    alternatives: ['rice_cakes', 'crisp_oats'],
  },
  digestives: {
    id: 'digestives',
    name: 'DIGESTIVES',
    hebrewName: 'ביסקוויט דייג׳סטיב',
    subtitle: 'ביסקוויט חיטה מיובא',
    aisleText: 'מבט מהמדף · מעבר 4',
    shelfLocation: 'מעבר 4 · מדף תחתון מימין לעוגיות',
    shelfLocationDetail: 'קופסאות הקראפט עם כיתוב DIGESTIVES',
    price: 13.50,
    servingSize: '30 גרם (2 ביסקוויטים)',
    nutrition: { calories: 142, protein: 2.2, sugar: 5, fat: 6, sodium: 210, fiber: 1.8 },
    nutritionLine: '142 קל׳ · 2.2 גרם חלבון · 5 גרם סוכר · 210 מ״ג נתרן',
    uncertainFor: ['gluten_free', 'lactose_free', 'low_sodium'],
    uncertainReason: 'לא ניתן לאמת את רשימת הרכיבים והנתרן מהאריזה הקדמית',
    uncertainGuidance: 'הביאו את גב האריזה קרוב לסורק העגלה לבדיקת גלוטן, חלב ונתרן.',
    scannedIngredientsText: 'רכיבים: קמח חיטה מלא (גלוטן), שמן דקלים, סוכר, אבקת חלב רזה (לקטוז), מלח (210 מ״ג נתרן למנה). ללא אגוזים.',
    scannedAllergens: { gluten: true, nuts: false, lactose: true, honey: false, animal: true },
    allergens: { gluten: true, nuts: false, lactose: true, honey: false, animal: true },
    allergenDetails: 'מכיל קמח חיטה (גלוטן), אבקת חלב (לקטוז) ונתרן גבוה.',
    ingredientsSummary: 'קמח חיטה מלא, סוכר, אבקת חלב, מלח.',
    cropBox: { x: 875, y: 516, w: 130, h: 122 },
    alternatives: ['rice_cakes', 'crisp_oats'],
  },
};

// All 11 contiguous row-level category frames on the Figma shelf (coordinates relative to 1216 x 680)
const SHELF_FRAMES = [
  // Top row
  { frameId: 'f_corn_flakes', productId: 'corn_flakes', row: 0, x: 79, y: 90, w: 215, h: 149 },
  { frameId: 'f_honey_rings', productId: 'honey_rings', row: 0, x: 299, y: 96, w: 200, h: 143 },
  { frameId: 'f_crisp_oats', productId: 'crisp_oats', row: 0, x: 504, y: 96, w: 317, h: 142 },
  { frameId: 'f_multigrain', productId: 'multigrain_cereal', row: 0, x: 825, y: 96, w: 317, h: 143 },
  // Middle row
  { frameId: 'f_granola_left', productId: 'granola', row: 1, x: 85, y: 300, w: 365, h: 136 },
  { frameId: 'f_oats_center', productId: 'oats', row: 1, x: 455, y: 327, w: 150, h: 109 },
  { frameId: 'f_granola_right', productId: 'granola', row: 1, x: 610, y: 300, w: 290, h: 136 },
  { frameId: 'f_oats_right', productId: 'oats', row: 1, x: 905, y: 327, w: 235, h: 109 },
  // Bottom row
  { frameId: 'f_rice_cakes', productId: 'rice_cakes', row: 2, x: 88, y: 496, w: 516, h: 142 },
  { frameId: 'f_oat_cookies', productId: 'oat_cookies', row: 2, x: 610, y: 516, w: 260, h: 122 },
  { frameId: 'f_digestives', productId: 'digestives', row: 2, x: 875, y: 516, w: 265, h: 122 },
];

// Smart contextual AI pairing rules (triggered when adding items or scanning shelf)
const AI_PAIRING_RULES = [
  {
    triggerKeywords: ['לזניה', 'דפי לזניה', 'lasagna', 'פסטה'],
    suggestionName: 'רוטב עגבניות איטלקי (ללא גלוטן ואגוזים)',
    category: 'רטבים ובישול',
    productId: null,
    reason: 'הוספת דפי לזניה לרשימה! מומלץ להוסיף רוטב עגבניות טבעי שתואם במלואו לפרופיל התזונתי שלך.',
  },
  {
    triggerKeywords: ['crisp oats', 'קריספ', 'דגנים', 'corn flakes', 'קורנפלקס'],
    suggestionName: 'משקה שיבולת שועל ללא גלוטן',
    category: 'מוצרי חלב ותחליפים',
    productId: null,
    reason: 'זיהינו דגני בוקר מתאימים ברשימה — משקה שיבולת שועל ללא גלוטן משלים ארוחת בוקר בטוחה.',
  },
  {
    triggerKeywords: ['rice cakes', 'פריכיות'],
    suggestionName: 'טחינה גולמית מלאה',
    category: 'ממרחים',
    productId: null,
    reason: 'פריכיות האורז מתאימות לפרופיל שלך! כדאי להוסיף טחינה מלאה כחטיף משביע וללא אלרגנים.',
  },
  {
    triggerKeywords: ['oats', 'שיבולת שועל'],
    suggestionName: 'אוכמניות טריות',
    category: 'פירות וירקות',
    productId: null,
    reason: 'מתאים מעולה לדייסת שיבולת שועל — עשיר בנוגדי חמצון ומתאים לכל ההגבלות בפרופיל.',
  },
];

// Suggested questions shown in the AI Suggestions / Assistant section
const AI_SUGGESTED_QUESTIONS = [
  { id: 'q_why_red', label: 'למה הגרנולה מסומנת באדום?', icon: 'alert' },
  { id: 'q_safe_alt', label: 'איזה מוצרים בטוחים יש על המדף?', icon: 'check' },
  { id: 'q_compare', label: 'השווה בין Crisp Oats ל-Rice Cakes', icon: 'compare' },
  { id: 'q_protein', label: 'מה המוצר הכי עתיר חלבון שמותר לי?', icon: 'spark' },
];

/**
 * Evaluate product compatibility against active restrictions + custom keywords + live scanned overrides.
 * Returns { status: 'green'|'yellow'|'red', headline: string, detail: string, triggeredRestrictions: string[] }
 */
function evaluateProductStatus(productId, profile, scannedOverrides = {}) {
  const product = PRODUCTS_CATALOG[productId];
  if (!product) {
    return { status: 'yellow', headline: 'סטטוס לא ידוע', detail: '', triggeredRestrictions: [] };
  }

  const restrictions = profile.restrictions || [];
  const customRestrictions = profile.customRestrictions || [];
  const isScanned = Boolean(scannedOverrides[productId]);
  const allergens = isScanned && product.scannedAllergens ? product.scannedAllergens : product.allergens;
  const ingredientsText = (isScanned && product.scannedIngredientsText
    ? product.scannedIngredientsText
    : product.ingredientsSummary + ' ' + (product.allergenDetails || '')
  ).toLowerCase();

  // Check if still uncertain (yellow) before scanning
  if (!isScanned && product.uncertainFor && product.uncertainFor.length > 0) {
    const relevantUncertain = product.uncertainFor.some((r) => restrictions.includes(r));
    if (relevantUncertain) {
      const targetName = profile.members && profile.members.length > 0
        ? profile.members[0].name
        : 'הפרופיל שלך';
      return {
        status: 'yellow',
        headline: `לא ידוע אם מתאים ל${targetName}`,
        detail: product.uncertainReason,
        triggeredRestrictions: [],
      };
    }
  }

  const reasons = [];
  const triggered = [];

  if (restrictions.includes('gluten_free') && allergens.gluten) {
    triggered.push('gluten_free');
    reasons.push('גלוטן / חיטה');
  }
  if (restrictions.includes('nut_free') && allergens.nuts) {
    triggered.push('nut_free');
    reasons.push(product.id === 'granola' ? 'פיסטוק, אגוזי מלך ובוטנים' : 'פיסטוק / אגוזים');
  }
  if (restrictions.includes('lactose_free') && allergens.lactose) {
    triggered.push('lactose_free');
    reasons.push('חלב / לקטוז');
  }
  if (restrictions.includes('vegan') && (allergens.animal || allergens.honey || allergens.lactose)) {
    triggered.push('vegan');
    reasons.push(allergens.honey ? 'דבש (לא טבעוני)' : 'רכיבים מן החי');
  }
  if (restrictions.includes('low_sodium') && product.nutrition.sodium > 130) {
    triggered.push('low_sodium');
    reasons.push(`נתרן גבוה (${product.nutrition.sodium} מ״ג למנה)`);
  }
  if (restrictions.includes('low_sugar') && product.nutrition.sugar > 6) {
    triggered.push('low_sugar');
    reasons.push(`סוכר גבוה (${product.nutrition.sugar} גרם למנה)`);
  }
  if (restrictions.includes('high_protein') && product.nutrition.protein < 3.5) {
    triggered.push('high_protein');
    reasons.push(`חלבון נמוך (${product.nutrition.protein} גרם למנה בלבד)`);
  }

  // Check custom user-typed restrictions
  customRestrictions.forEach((customTerm) => {
    const term = customTerm.trim().toLowerCase();
    if (term && ingredientsText.includes(term)) {
      triggered.push(`custom:${customTerm}`);
      reasons.push(`מכיל "${customTerm}"`);
    }
  });

  if (reasons.length > 0) {
    // Match Figma's personal naming when Shira & Yonatan are active
    let headline = 'לא מתאים לפרופיל שלך';
    if (profile.id === 'shira_yonatan') {
      const hitsShira = triggered.includes('gluten_free');
      const hitsYonatan = triggered.includes('nut_free');
      if (hitsYonatan && !hitsShira) headline = 'אסור ליונתן';
      else if (hitsShira && !hitsYonatan) headline = 'אסור לשירה';
      else if (hitsShira && hitsYonatan) headline = product.id === 'granola' ? 'אסור ליונתן' : 'אסור לשירה ויונתן';
    }
    return {
      status: 'red',
      headline,
      detail: `אלרגנים / מגבלות שזוהו: ${reasons.join(', ')}.`,
      triggeredRestrictions: triggered,
    };
  }

  const allowedHeadline = profile.id === 'shira_yonatan'
    ? 'מותר לשירה ויונתן'
    : `מותר ל${profile.displayName || 'פרופיל הפעיל'}`;

  return {
    status: 'green',
    headline: allowedHeadline,
    detail: isScanned ? 'אומת בסריקת רכיבים על העגלה ✓' : 'לפי הסריקה הנוכחית',
    triggeredRestrictions: [],
  };
}
