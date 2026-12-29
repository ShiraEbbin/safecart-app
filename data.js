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

// Reference panoramic shelf dimensions (3 seamless bays stitched: 3456 x 680)
const SHELF_VIEWPORT_REF = { width: 3456, height: 680 };

const AISLE_SECTIONS = [
  { id: 'bay1', label: 'דגנים וגרנולה', aisleTitle: 'מעבר 4א · דגנים וגרנולה', xStart: 0, xEnd: 1168 },
  { id: 'bay2', label: 'פסטה ורטבים', aisleTitle: 'מעבר 4ב · פסטה ורטבים', xStart: 1168, xEnd: 2288 },
  { id: 'bay3', label: 'משקאות וחטיפים', aisleTitle: 'מעבר 4ג · משקאות וחטיפים', xStart: 2288, xEnd: 3456 },
];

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

  // ==================== BAY 2: PASTA, SAUCES & CRACKERS ====================
  spaghetti: {
    id: 'spaghetti',
    name: 'SPAGHETTI',
    hebrewName: 'ספגטי חיטה קלאסי',
    subtitle: 'פסטה חיטת דורום איטלקית',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף עליון בצד שמאל',
    shelfLocationDetail: 'האריזות הכחולות בתחילת אזור הפסטה',
    price: 8.90,
    servingSize: '85 גרם',
    nutrition: { calories: 300, protein: 11, sugar: 2, fat: 1.5, sodium: 10, fiber: 3 },
    nutritionLine: '300 קל׳ · 11 גרם חלבון · 2 גרם סוכר · 10 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'קמח סמולינה מחיטת דורום (מכיל גלוטן).',
    ingredientsSummary: '100% קמח חיטת דורום (גלוטן), מים.',
    cropBox: { x: 1200, y: 98, w: 94, h: 141 },
    alternatives: ['lentil_pasta', 'quinoa_pasta'],
  },
  lasagna_sheets: {
    id: 'lasagna_sheets',
    name: 'LASAGNA SHEETS',
    hebrewName: 'דפי לזניה',
    subtitle: 'דפי פסטה ללזניה ללא בישול מוקדם',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף עליון ליד הספגטי',
    shelfLocationDetail: 'האריזות האדומות-שמנת מעל רוטב העגבניות',
    price: 13.90,
    servingSize: '60 גרם',
    nutrition: { calories: 210, protein: 7.5, sugar: 1.5, fat: 1, sodium: 15, fiber: 2 },
    nutritionLine: '210 קל׳ · 7.5 גרם חלבון · 1.5 גרם סוכר · 15 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'חיטת דורום (גלוטן).',
    ingredientsSummary: 'קמח חיטת דורום (גלוטן), מים.',
    cropBox: { x: 1485, y: 98, w: 82, h: 141 },
    alternatives: ['lentil_pasta', 'quinoa_pasta'],
  },
  lentil_pasta: {
    id: 'lentil_pasta',
    name: 'LENTIL PASTA',
    hebrewName: 'פסטה עדשים אדומות',
    subtitle: 'פסטה ללא גלוטן עתירת חלבון',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף עליון מימין ללזניה',
    shelfLocationDetail: 'האריזות הכתומות-ירוקות במרכז אזור הפסטה',
    price: 15.90,
    servingSize: '85 גרם',
    nutrition: { calories: 290, protein: 21, sugar: 2, fat: 1.5, sodium: 12, fiber: 8 },
    nutritionLine: '290 קל׳ · 21 גרם חלבון · 2 גרם סוכר · 8 גרם סיבים',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: '100% קמח עדשים אדומות אורגניות. ללא גלוטן, ללא אגוזים, טבעוני.',
    cropBox: { x: 1737, y: 98, w: 104, h: 141 },
    alternatives: ['quinoa_pasta'],
  },
  quinoa_pasta: {
    id: 'quinoa_pasta',
    name: 'QUINOA PASTA',
    hebrewName: 'פסטה קינואה מלאה',
    subtitle: 'פסטה אורגנית ללא גלוטן',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף עליון בצד ימין',
    shelfLocationDetail: 'האריזות הטורקיז-לבנות ליד פסטת העדשים',
    price: 16.50,
    servingSize: '85 גרם',
    nutrition: { calories: 280, protein: 10, sugar: 1, fat: 2, sodium: 10, fiber: 6 },
    nutritionLine: '280 קל׳ · 10 גרם חלבון · 1 גרם סוכר · 10 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'קמח קינואה (60%), קמח אורז מלא (40%). מפעל נקי מגלוטן ואגוזים.',
    cropBox: { x: 2051, y: 98, w: 104, h: 141 },
    alternatives: ['lentil_pasta'],
  },
  tomato_sauce: {
    id: 'tomato_sauce',
    name: 'TOMATO SAUCE',
    hebrewName: 'רוטב עגבניות איטלקי',
    subtitle: 'רוטב עגבניות טבעי ללא תוספת סוכר',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף אמצעי מתחת לדפי הלזניה',
    shelfLocationDetail: 'צנצנות הזכוכית האדומות בצד שמאל',
    price: 14.50,
    servingSize: '100 גרם',
    nutrition: { calories: 48, protein: 1.8, sugar: 4, fat: 1.2, sodium: 110, fiber: 2.2 },
    nutritionLine: '48 קל׳ · 1.8 גרם חלבון · 4 גרם סוכר · 110 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'עגבניות איטלקיות (92%), שמן זית, בזיליקום, שום, מלח ים. ללא גלוטן ואגוזים.',
    cropBox: { x: 1315, y: 325, w: 92, h: 111 },
    alternatives: [],
  },
  basil_pesto: {
    id: 'basil_pesto',
    name: 'BASIL PESTO',
    hebrewName: 'רוטב פסטו בזיליקום',
    subtitle: 'פסטו איטלקי בצנצנת מיובאת',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף אמצעי ליד רוטב העגבניות',
    shelfLocationDetail: 'הצנצנות הירוקות במרכז מדף הרטבים',
    price: 18.90,
    servingSize: '30 גרם',
    nutrition: { calories: 140, protein: 2, sugar: 1, fat: 14, sodium: 210, fiber: 1 },
    nutritionLine: '140 קל׳ · 2 גרם חלבון · 14 גרם שומן · 210 מ״ג נתרן',
    uncertainFor: ['nut_free', 'lactose_free'],
    uncertainReason: 'פסטו מסורתי עשוי להכיל צנוברים, קשיו או גבינת פרמזן',
    uncertainGuidance: 'סרקו את תווית הרכיבים בגב הצנצנת לאימות אגוזים ורכיבי חלב.',
    scannedIngredientsText: 'רכיבים: בזיליקום (42%), שמן זית, אגוזי קשיו וצנוברים (8%), גבינת פרמזן (חלב/לקטוז), מלח (210 מ״ג נתרן).',
    scannedAllergens: { gluten: false, nuts: true, lactose: true, honey: false, animal: true },
    allergens: { gluten: false, nuts: true, lactose: true, honey: false, animal: true },
    allergenDetails: 'מכיל אגוזי קשיו וצנוברים + גבינת פרמזן (לקטוז).',
    ingredientsSummary: 'בזיליקום, שמן זית, אגוזי קשיו, פרמזן, מלח.',
    cropBox: { x: 1636, y: 325, w: 94, h: 111 },
    alternatives: ['tomato_sauce'],
  },
  alfredo_sauce: {
    id: 'alfredo_sauce',
    name: 'ALFREDO SAUCE',
    hebrewName: 'רוטב אלפרדו שמנת',
    subtitle: 'רוטב שמנת ופרמזן עשיר',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף אמצעי בצד ימין',
    shelfLocationDetail: 'הצנצנות הלבנות מימין לפסטו',
    price: 19.50,
    servingSize: '60 גרם',
    nutrition: { calories: 110, protein: 2.5, sugar: 2, fat: 9.5, sodium: 290, fiber: 0 },
    nutritionLine: '110 קל׳ · 2.5 גרם חלבון · 9.5 גרם שומן · 290 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: true, honey: false, animal: true },
    allergenDetails: 'מכיל שמנת וגבינת פרמזן (לקטוז), קמח חיטה להסמכה (גלוטן) ונתרן גבוה.',
    ingredientsSummary: 'שמנת מתוקה (חלב), גבינת פרמזן (חלב), חמאה, קמח חיטה (גלוטן), מלח.',
    cropBox: { x: 1951, y: 325, w: 96, h: 111 },
    alternatives: ['tomato_sauce'],
  },
  gf_pretzels: {
    id: 'gf_pretzels',
    name: 'GF PRETZELS',
    hebrewName: 'בייגלה ללא גלוטן',
    subtitle: 'בייגלה אפוי פריך ללא גלוטן ואגוזים',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף תחתון בצד שמאל',
    shelfLocationDetail: 'השקיות הכחולות עם כיתוב GF PRETZELS',
    price: 15.50,
    servingSize: '30 גרם',
    nutrition: { calories: 118, protein: 4, sugar: 1, fat: 1.5, sodium: 120, fiber: 2.5 },
    nutritionLine: '118 קל׳ · 4 גרם חלבון · 1 גרם סוכר · 120 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'עמילן תירס, קמח אורז, שמן חמניות, מלח ים עדין. מפעל נקי מגלוטן ואגוזים.',
    cropBox: { x: 1208, y: 486, w: 100, h: 146 },
    alternatives: ['corn_crackers', 'rice_cakes'],
  },
  spelt_crackers: {
    id: 'spelt_crackers',
    name: 'SPELT CRACKERS',
    hebrewName: 'קרקר כוסמין מלא',
    subtitle: 'קרקרים אפויים מקמח כוסמין',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף תחתון במרכז',
    shelfLocationDetail: 'הקופסאות החומות בין הבייגלה לקרקר התירס',
    price: 14.90,
    servingSize: '30 גרם',
    nutrition: { calories: 130, protein: 4, sugar: 1.5, fat: 4, sodium: 165, fiber: 3 },
    nutritionLine: '130 קל׳ · 4 גרם חלבון · 1.5 גרם סוכר · 165 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'קמח כוסמין מלא (מכיל גלוטן).',
    ingredientsSummary: 'קמח כוסמין מלא (גלוטן), שמן זית, שומשום, מלח ים.',
    cropBox: { x: 1615, y: 492, w: 88, h: 136 },
    alternatives: ['gf_pretzels', 'corn_crackers'],
  },
  corn_crackers: {
    id: 'corn_crackers',
    name: 'CORN CRACKERS',
    hebrewName: 'קרקר תירס פריך',
    subtitle: 'קרקר תירס אפוי ללא גלוטן',
    aisleText: 'מבט מהמדף · מעבר 4ב (פסטה ורטבים)',
    shelfLocation: 'מעבר 4ב · מדף תחתון בצד ימין',
    shelfLocationDetail: 'הקופסאות הצהובות-זהובות מימין לקרקר הכוסמין',
    price: 13.90,
    servingSize: '30 גרם',
    nutrition: { calories: 112, protein: 3.5, sugar: 1, fat: 2, sodium: 85, fiber: 2.5 },
    nutritionLine: '112 קל׳ · 3.5 גרם חלבון · 1 גרם סוכר · 85 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'קמח תירס מלא (85%), שמן זית, מלח ים עדין. ללא גלוטן, ללא אגוזים, טבעוני.',
    cropBox: { x: 1884, y: 494, w: 94, h: 134 },
    alternatives: ['gf_pretzels', 'rice_cakes'],
  },

  // ==================== BAY 3: PLANT MILKS, SPREADS & SNACKS ====================
  oat_milk: {
    id: 'oat_milk',
    name: 'OAT MILK',
    hebrewName: 'משקה שיבולת שועל ללא גלוטן',
    subtitle: 'משקה צמחי מועשר בסידן ללא סוכר',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף עליון בצד שמאל',
    shelfLocationDetail: 'הקרטונים הירוקים-לבנים בתחילת מדף המשקאות',
    price: 13.90,
    servingSize: '200 מ״ל',
    nutrition: { calories: 88, protein: 3.8, sugar: 3, fat: 2.8, sodium: 70, fiber: 2 },
    nutritionLine: '88 קל׳ · 3.8 גרם חלבון · 3 גרם סוכר · 70 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'מים, שיבולת שועל ללא גלוטן (12%), שמן חמניות, סידן. ללא גלוטן, אגוזים ולקטוז.',
    cropBox: { x: 2324, y: 94, w: 84, h: 145 },
    alternatives: ['soy_milk', 'coconut_milk'],
  },
  almond_milk: {
    id: 'almond_milk',
    name: 'ALMOND MILK',
    hebrewName: 'משקה שקדים',
    subtitle: 'משקה שקדים קלויים ללא תוספת סוכר',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף עליון ליד משקה שיבולת השועל',
    shelfLocationDetail: 'הקרטונים הכחולים-שמנת עם איור שקדים',
    price: 14.50,
    servingSize: '200 מ״ל',
    nutrition: { calories: 46, protein: 1.5, sugar: 0.5, fat: 3.5, sodium: 90, fiber: 1 },
    nutritionLine: '46 קל׳ · 1.5 גרם חלבון · 0.5 גרם סוכר · 90 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: true, lactose: false, honey: false, animal: false },
    allergenDetails: 'מכיל שקדים (אגוזי עץ — אסור לאלרגיית אגוזים).',
    ingredientsSummary: 'מים, שקדים (5%), סידן, מלח ים.',
    cropBox: { x: 2578, y: 94, w: 84, h: 145 },
    alternatives: ['oat_milk', 'soy_milk', 'coconut_milk'],
  },
  soy_milk: {
    id: 'soy_milk',
    name: 'SOY MILK',
    hebrewName: 'משקה סויה עתיר חלבון',
    subtitle: 'משקה סויה טבעי ללא סוכר',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף עליון מימין למשקה השקדים',
    shelfLocationDetail: 'הקרטונים התכולים במרכז מדף המשקאות',
    price: 12.50,
    servingSize: '200 מ״ל',
    nutrition: { calories: 76, protein: 7, sugar: 1, fat: 3.6, sodium: 65, fiber: 1.2 },
    nutritionLine: '76 קל׳ · 7 גרם חלבון · 1 גרם סוכר · 65 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'מים, פולי סויה קלופים (9%), סידן. ללא גלוטן, ללא אגוזים, ללא לקטוז.',
    cropBox: { x: 2848, y: 94, w: 94, h: 145 },
    alternatives: ['oat_milk', 'coconut_milk'],
  },
  coconut_milk: {
    id: 'coconut_milk',
    name: 'COCONUT MILK',
    hebrewName: 'משקה קוקוס',
    subtitle: 'משקה קוקוס קליל לשתייה',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף עליון בצד ימין',
    shelfLocationDetail: 'הקרטונים הטורקיז בקצה המדף העליון',
    price: 14.90,
    servingSize: '200 מ״ל',
    nutrition: { calories: 42, protein: 0.6, sugar: 2, fat: 3.2, sodium: 50, fiber: 0.5 },
    nutritionLine: '42 קל׳ · 0.6 גרם חלבון · 2 גרם סוכר · 50 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'מים, קרם קוקוס (6%), סידן. ללא גלוטן, אגוזי עץ ולקטוז.',
    cropBox: { x: 3133, y: 94, w: 110, h: 145 },
    alternatives: ['oat_milk', 'soy_milk'],
  },
  pure_tahini: {
    id: 'pure_tahini',
    name: 'PURE TAHINI',
    hebrewName: 'טחינה גולמית מלאה',
    subtitle: '100% שומשום מלא איכותי',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף אמצעי בצד שמאל',
    shelfLocationDetail: 'צנצנות הטחינה הבהירות עם תווית ירוקה',
    price: 16.90,
    servingSize: '20 גרם',
    nutrition: { calories: 125, protein: 4.8, sugar: 0.2, fat: 11, sodium: 10, fiber: 2 },
    nutritionLine: '125 קל׳ · 4.8 גרם חלבון · 0.2 גרם סוכר · 10 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: '100% זרעי שומשום מלא טחון. ללא גלוטן, ללא אגוזים, טבעוני ודל נתרן.',
    cropBox: { x: 2334, y: 324, w: 84, h: 112 },
    alternatives: ['berry_jam'],
  },
  pistachio_spread: {
    id: 'pistachio_spread',
    name: 'PISTACHIO SPREAD',
    hebrewName: 'ממרח פיסטוק קלוי',
    subtitle: 'ממרח פיסטוק מתוק עשיר',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף אמצעי ליד הטחינה',
    shelfLocationDetail: 'הצנצנות הירוקות עם כיתוב PISTACHIO SPREAD',
    price: 26.90,
    servingSize: '20 גרם',
    nutrition: { calories: 118, protein: 3, sugar: 9, fat: 8, sodium: 35, fiber: 1.5 },
    nutritionLine: '118 קל׳ · 3 גרם חלבון · 9 גרם סוכר · 8 גרם שומן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: true, lactose: true, honey: false, animal: true },
    allergenDetails: 'מכיל פיסטוק (45%) ואבקת חלב (לקטוז).',
    ingredientsSummary: 'פיסטוק קלוי (45%), סוכר, שמן צמחי, אבקת חלב (לקטוז).',
    cropBox: { x: 2585, y: 324, w: 82, h: 112 },
    alternatives: ['pure_tahini', 'berry_jam'],
  },
  peanut_butter: {
    id: 'peanut_butter',
    name: 'PEANUT BUTTER',
    hebrewName: 'חמאת בוטנים טבעית',
    subtitle: 'ממרח בוטנים קלויים',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף אמצעי במרכז-ימין',
    shelfLocationDetail: 'הצנצנות החומות-כתומות ליד ממרח הפיסטוק',
    price: 19.90,
    servingSize: '20 גרם',
    nutrition: { calories: 122, protein: 5.5, sugar: 1.5, fat: 10, sodium: 25, fiber: 1.8 },
    nutritionLine: '122 קל׳ · 5.5 גרם חלבון · 1.5 גרם סוכר · 25 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: true, lactose: false, honey: false, animal: false },
    allergenDetails: 'מכיל בוטנים (ועלול להכיל אגוזי עץ ופיסטוק).',
    ingredientsSummary: 'בוטנים קלויים (99%), מלח ים. עלול להכיל אגוזים ופיסטוק.',
    cropBox: { x: 2852, y: 320, w: 82, h: 116 },
    alternatives: ['pure_tahini', 'berry_jam'],
  },
  berry_jam: {
    id: 'berry_jam',
    name: 'BERRY JAM',
    hebrewName: 'קונפיטורת פירות יער',
    subtitle: 'ריבת פירות יער טבעית',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף אמצעי בצד ימין',
    shelfLocationDetail: 'הצנצנות הבורדו בקצה מדף הממרחים',
    price: 15.90,
    servingSize: '20 גרם',
    nutrition: { calories: 46, protein: 0.2, sugar: 9.5, fat: 0, sodium: 5, fiber: 0.6 },
    nutritionLine: '46 קל׳ · 0.2 גרם חלבון · 9.5 גרם סוכר · 5 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'פירות יער (65%), סוכר פירות, פקטין טבעי, מיץ לימון. ללא גלוטן ואגוזים.',
    cropBox: { x: 3095, y: 324, w: 86, h: 112 },
    alternatives: ['pure_tahini'],
  },
  protein_bars: {
    id: 'protein_bars',
    name: 'PROTEIN BARS',
    hebrewName: 'חטיפי חלבון',
    subtitle: 'מארז חטיפי חלבון מיובאים (18g חלבון)',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף תחתון בצד שמאל',
    shelfLocationDetail: 'הקופסאות הטורקיז-כהות בתחילת המדף התחתון',
    price: 29.90,
    servingSize: '55 גרם (חטיף)',
    nutrition: { calories: 210, protein: 18, sugar: 3, fat: 7, sodium: 110, fiber: 6 },
    nutritionLine: '210 קל׳ · 18 גרם חלבון · 3 גרם סוכר · 6 גרם סיבים',
    uncertainFor: ['gluten_free', 'nut_free', 'lactose_free'],
    uncertainReason: 'חטיף חלבון מיובא — יש לוודא אם מכיל מי גבינה, גלוטן או עקבות אגוזים',
    uncertainGuidance: 'סרקו את טבלת הרכיבים בגב הקופסה כדי לאמת התאמה לאלרגיות.',
    scannedIngredientsText: 'רכיבים: חלבון אפונה (32%), סיבי עולש, קקאו, שמן קוקוס, ממתיק סטיביה. מאושר ללא גלוטן, ללא אגוזים ובוטנים, טבעוני 100%.',
    scannedAllergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'חלבון אפונה (32%), קקאו, סיבים, שמן קוקוס.',
    cropBox: { x: 2322, y: 514, w: 80, h: 116 },
    alternatives: ['corn_chips', 'rice_cakes'],
  },
  corn_chips: {
    id: 'corn_chips',
    name: 'CORN CHIPS',
    hebrewName: 'טורטייה צ׳יפס תירס',
    subtitle: 'חטיף תירס מלא קלוי במלח ים',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף תחתון במרכז',
    shelfLocationDetail: 'השקיות הצהובות-ירוקות ליד חטיפי החלבון',
    price: 11.90,
    servingSize: '30 גרם',
    nutrition: { calories: 145, protein: 2.5, sugar: 0.5, fat: 6.5, sodium: 95, fiber: 2 },
    nutritionLine: '145 קל׳ · 2.5 גרם חלבון · 0.5 גרם סוכר · 95 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    ingredientsSummary: 'תירס מלא (82%), שמן חמניות, מלח ים עדין. ללא גלוטן, ללא אגוזים, טבעוני.',
    cropBox: { x: 2638, y: 486, w: 102, h: 144 },
    alternatives: ['rice_cakes', 'gf_pretzels'],
  },
  trail_mix: {
    id: 'trail_mix',
    name: 'TRAIL MIX',
    hebrewName: 'מיקס אגוזים ופירות יבשים',
    subtitle: 'תערובת פיסטוק, שקדים, קשיו וחמוציות',
    aisleText: 'מבט מהמדף · מעבר 4ג (משקאות וחטיפים)',
    shelfLocation: 'מעבר 4ג · מדף תחתון בצד ימין',
    shelfLocationDetail: 'שקיות הקראפט בקצה המדף התחתון',
    price: 22.90,
    servingSize: '30 גרם',
    nutrition: { calories: 162, protein: 5, sugar: 8, fat: 11, sodium: 20, fiber: 2.5 },
    nutritionLine: '162 קל׳ · 5 גרם חלבון · 8 גרם סוכר · 20 מ״ג נתרן',
    uncertainFor: [],
    allergens: { gluten: false, nuts: true, lactose: false, honey: false, animal: false },
    allergenDetails: 'מכיל פיסטוק, שקדים, קשיו ואגוזי מלך.',
    ingredientsSummary: 'פיסטוק, שקדים, אגוזי קשיו, בוטנים, חמוציות מיובשות.',
    cropBox: { x: 3060, y: 492, w: 98, h: 138 },
    alternatives: ['corn_chips', 'rice_cakes'],
  },

  // ==================== REAL SCANNED PRODUCTS DATABASE (Archive 2 Physical Packages) ====================
  knorr_soup_croutons: {
    id: 'knorr_soup_croutons',
    category: 'soup',
    isRealCameraProduct: true,
    imageUrl: 'assets/products/knorr-soup.jpg',
    visualCues: 'Green and warm-tan twin sachet pack "Knorr קנור ישראל" "נמס בכוס" "מרק בטעם עוף עם קרוטונים" "הסדרה הכפרית" with dark-green mug graphic with red "נמס בכוס" logo, carrot and celery photo, "כ-92 קלוריות למנה", or back kraft-colored label with Knorr mug + Hebrew ingredients starting with "קרוטונים (39.5%) [קמח חיטה (מכיל גלוטן)]" and allergen box "מכיל: גלוטן (חיטה), סלרי. עלול להכיל: ביצים, סויה, שומשום".',
    name: 'Knorr נמס בכוס · מרק בטעם עוף עם קרוטונים',
    hebrewName: 'קנור נמס בכוס — הסדרה הכפרית (2×24 גרם)',
    subtitle: 'אבקת מרק אישי להכנה מהירה עם קרוטונים · פרווה',
    aisleText: 'זוהה במצלמה החיה · מסד מוצרים אמיתי',
    shelfLocation: 'מעבר מרקים ובישול מהיר',
    shelfLocationDetail: 'אריזת זוגות ירוקה-חום של Knorr (48 גרם)',
    price: 6.80,
    servingSize: '200 מ״ל מרק מוכן (שקית אחת)',
    nutrition: { calories: 92, protein: 2.4, sugar: 2.2, fat: 3.4, sodium: 530, fiber: 5 },
    nutritionLine: '92 קל׳ · 2.4 גרם חלבון · 2.2 גרם סוכר · 530 מ״ג נתרן · 5 גרם סיבים (ל-100 גרם אבקה: 382 קל׳, 2210 מ״ג נתרן)',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'מכיל: גלוטן (חיטה בקרוטונים 39.5%), סלרי. עלול להכיל: ביצים, סויה, שומשום. נתרן גבוה (530 מ״ג למנה).',
    ingredientsSummary: 'קרוטונים (39.5%) [קמח חיטה (מכיל גלוטן), שמן צמחי, מלח, שמרים], סיבי עולש, מלטודקסטרין, ירקות מיובשים (גזר 5.5%, בצל, סלרי 2%, כרישה, פטרוזיליה), עמילן תפוח אדמה, מלח, סוכר, תבלינים.',
    cropBox: { x: 0, y: 0, w: 100, h: 100 },
    alternatives: ['haddar_mandel_minis', 'rice_cakes', 'crisp_oats'],
  },
  rami_levy_penne: {
    id: 'rami_levy_penne',
    category: 'pasta',
    isRealCameraProduct: true,
    imageUrl: 'assets/products/rami-levy-penne.jpg',
    visualCues: 'Clear plastic pasta bag with vertical red center stripe, white oval label "פסטה פנה" "Penne Pasta", top red header "רמי לוי שיווק השקמה — סל הקניות הזול במדינה", "פסטה מחיטת דורום מובחרת", or back clear/white label showing "פנה ריגטה", "קמח מחיטת דורום (100%) (מכיל גלוטן)", nutrition table 363 dry / 170 cooked kcal, 13.5g / 6.3g protein.',
    name: 'רמי לוי · פסטה פנה ריגטה',
    hebrewName: 'פסטה פנה 100% חיטת דורום (500 גרם)',
    subtitle: 'פסטה מחיטת דורום מובחרת · כשר פרווה למהדרין',
    aisleText: 'זוהה במצלמה החיה · מסד מוצרים אמיתי',
    shelfLocation: 'מעבר 4ב · אזור הפסטות',
    shelfLocationDetail: 'שקית שקופה עם פס אדום של רמי לוי (500 גרם)',
    price: 5.90,
    servingSize: '100 גרם מבושל',
    nutrition: { calories: 170, protein: 6.3, sugar: 0, fat: 0.8, sodium: 0, fiber: 2.5 },
    nutritionLine: '170 קל׳ · 6.3 גרם חלבון · 0 גרם סוכר · 0.8 גרם שומן (ביבש ל-100 גרם: 363 קל׳, 13.5 גרם חלבון, 0 מ״ג נתרן)',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'מכיל: חיטה — גלוטן (100% קמח חיטת דורום).',
    ingredientsSummary: 'קמח מחיטת דורום (100%) (מכיל גלוטן). כשר פרווה למהדרין.',
    cropBox: { x: 0, y: 0, w: 100, h: 100 },
    alternatives: ['lentil_pasta', 'quinoa_pasta'],
  },
  haddar_mandel_minis: {
    id: 'haddar_mandel_minis',
    category: 'croutons',
    isRealCameraProduct: true,
    imageUrl: 'assets/products/haddar-mandel.jpg',
    visualCues: 'Tall clear cylindrical plastic jar with black screw-on cap, white wraparound label with vertical brown & purple strip "GLUTEN FREE / SOUP CROUTONS", red diamond "HADDAR" logo, bold purple "MANDEL MINIS", yellow square crouton pieces illustration, OU-P PARVE and GFCO Gluten Free seal, or sideways Nutrition Facts table showing 35 calories per 1 tbsp (7g), Sodium 65mg, Total Carb 5g, Sugars 0g, ברכתו שהכל.',
    name: 'HADDAR · MANDEL MINIS (שקדי מרק ללא גלוטן)',
    hebrewName: 'שקדי מרק מיני ללא גלוטן — הדר (335 גרם)',
    subtitle: 'קרוטוני מרק מאושרים ללא גלוטן (GFCO) · פרווה · ללא חומרים מלאכותיים',
    aisleText: 'זוהה במצלמה החיה · מסד מוצרים אמיתי',
    shelfLocation: 'מעבר מרקים ומוצרים ללא גלוטן',
    shelfLocationDetail: 'מיכל שקוף גבוה עם מכסה שחור ותווית HADDAR לבנה-סגולה',
    price: 19.90,
    servingSize: 'כף אחת (7 גרם)',
    nutrition: { calories: 35, protein: 0, sugar: 0, fat: 2, sodium: 65, fiber: 0 },
    nutritionLine: '35 קל׳ · 0 גרם סוכר · 2 גרם שומן (0.5 גרם רווי) · 5 גרם פחמימות · 65 מ״ג נתרן · 0 גרם חלבון',
    uncertainFor: ['vegan'],
    uncertainReason: 'שקדי מרק ללא גלוטן עשויים להכיל ביצים — לטבעונים מומלץ לאמת רכיבים בגב המיכל',
    uncertainGuidance: 'סרקו את צד הרכיבים כדי לבדוק התאמה מלאה לתזונה טבעונית.',
    scannedIngredientsText: 'מאושר ללא גלוטן (GFCO Certified Gluten Free), ללא אגוזים ובוטנים, ללא לקטוז (OU-P Parve), ללא חומרים מלאכותיים. עשוי להכיל ביצים (לא טבעוני).',
    scannedAllergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: true },
    allergens: { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'מאושר ללא גלוטן (GFCO), ללא אגוזים, פרווה (ללא לקטוז), 0 גרם סוכר ודל נתרן (65 מ״ג למנה).',
    ingredientsSummary: 'מאושר ללא גלוטן (GFCO), ללא חומרים מלאכותיים, OU-P פרווה, תוצרת ישראל (335 גרם / 40 מנות).',
    cropBox: { x: 0, y: 0, w: 100, h: 100 },
    alternatives: ['rice_cakes', 'crisp_oats'],
  },
  rami_levy_lasagna: {
    id: 'rami_levy_lasagna',
    category: 'pasta',
    isRealCameraProduct: true,
    imageUrl: 'assets/products/rami-levy-lasagna.jpg',
    visualCues: 'Solid red rectangular cardboard box "רמי לוי שיווק השקמה" with bold white Hebrew title "לזניה", "פסטה 100% חיטת דורום", Italian flag, baked lasagna dish with tomatoes photo, "תכולה: 500 גרם", or red side panel with white Hebrew nutrition table (356 dry / 131 cooked kcal, 11.5g / 4.2g protein, 0mg sodium) and allergen note "מכיל חיטה - גלוטן. עלול להכיל עקבות של ביצים, סויה וחרדל".',
    name: 'רמי לוי · לזניה (100% חיטת דורום)',
    hebrewName: 'דפי לזניה — מיוצר באיטליה (500 גרם)',
    subtitle: 'פסטה 100% חיטת דורום · כשר פרווה למהדרין',
    aisleText: 'זוהה במצלמה החיה · מסד מוצרים אמיתי',
    shelfLocation: 'מעבר 4ב · מדף עליון (אזור הלזניה והפסטות)',
    shelfLocationDetail: 'קופסת קרטון אדומה של רמי לוי עם דגל איטליה (500 גרם)',
    price: 9.90,
    servingSize: '100 גרם מבושל',
    nutrition: { calories: 131, protein: 4.2, sugar: 1.3, fat: 0.6, sodium: 0, fiber: 1.1 },
    nutritionLine: '131 קל׳ · 4.2 גרם חלבון · 1.3 גרם סוכר · 0 מ״ג נתרן · 1.1 גרם סיבים (ביבש ל-100 גרם: 356 קל׳, 11.5 גרם חלבון)',
    uncertainFor: [],
    allergens: { gluten: true, nuts: false, lactose: false, honey: false, animal: false },
    allergenDetails: 'מכיל: חיטה — גלוטן (100% סמולינה מחיטת דורום). עלול להכיל עקבות של: ביצים, סויה וחרדל.',
    ingredientsSummary: 'קמח (סמולינה) מחיטת דורום (מכיל גלוטן) — 100%. מיוצר באיטליה, כשר פרווה למהדרין, 0 מ״ג נתרן.',
    cropBox: { x: 0, y: 0, w: 100, h: 100 },
    alternatives: ['lentil_pasta', 'quinoa_pasta'],
  },
};

const REAL_CAMERA_PRODUCT_IDS = [
  'haddar_mandel_minis',
  'knorr_soup_croutons',
  'rami_levy_penne',
  'rami_levy_lasagna',
];

// All 32 contiguous row-level category frames across the 3-bay panoramic shelf (3456 x 680)
const SHELF_FRAMES = [
  // ==================== BAY 1: CEREALS, GRANOLA & BISCUITS (X: 0..1168) ====================
  { frameId: 'f_corn_flakes', productId: 'corn_flakes', bay: 'bay1', row: 0, x: 79, y: 90, w: 215, h: 149 },
  { frameId: 'f_honey_rings', productId: 'honey_rings', bay: 'bay1', row: 0, x: 299, y: 96, w: 200, h: 143 },
  { frameId: 'f_crisp_oats', productId: 'crisp_oats', bay: 'bay1', row: 0, x: 504, y: 96, w: 317, h: 142 },
  { frameId: 'f_multigrain', productId: 'multigrain_cereal', bay: 'bay1', row: 0, x: 825, y: 96, w: 317, h: 143 },
  { frameId: 'f_granola_left', productId: 'granola', bay: 'bay1', row: 1, x: 85, y: 300, w: 365, h: 136 },
  { frameId: 'f_oats_center', productId: 'oats', bay: 'bay1', row: 1, x: 455, y: 327, w: 150, h: 109 },
  { frameId: 'f_granola_right', productId: 'granola', bay: 'bay1', row: 1, x: 610, y: 300, w: 290, h: 136 },
  { frameId: 'f_oats_right', productId: 'oats', bay: 'bay1', row: 1, x: 905, y: 327, w: 235, h: 109 },
  { frameId: 'f_rice_cakes', productId: 'rice_cakes', bay: 'bay1', row: 2, x: 88, y: 496, w: 516, h: 142 },
  { frameId: 'f_oat_cookies', productId: 'oat_cookies', bay: 'bay1', row: 2, x: 610, y: 516, w: 260, h: 122 },
  { frameId: 'f_digestives', productId: 'digestives', bay: 'bay1', row: 2, x: 875, y: 516, w: 265, h: 122 },

  // ==================== BAY 2: PASTA, SAUCES & CRACKERS (X: 1168..2288) ====================
  { frameId: 'f_spaghetti', productId: 'spaghetti', bay: 'bay2', row: 0, x: 1200, y: 98, w: 282, h: 141 },
  { frameId: 'f_lasagna', productId: 'lasagna_sheets', bay: 'bay2', row: 0, x: 1485, y: 98, w: 244, h: 141 },
  { frameId: 'f_lentil_pasta', productId: 'lentil_pasta', bay: 'bay2', row: 0, x: 1737, y: 98, w: 312, h: 141 },
  { frameId: 'f_quinoa_pasta', productId: 'quinoa_pasta', bay: 'bay2', row: 0, x: 2051, y: 98, w: 207, h: 141 },
  { frameId: 'f_tomato_sauce', productId: 'tomato_sauce', bay: 'bay2', row: 1, x: 1210, y: 325, w: 402, h: 111 },
  { frameId: 'f_basil_pesto', productId: 'basil_pesto', bay: 'bay2', row: 1, x: 1636, y: 325, w: 284, h: 111 },
  { frameId: 'f_alfredo_sauce', productId: 'alfredo_sauce', bay: 'bay2', row: 1, x: 1951, y: 325, w: 287, h: 111 },
  { frameId: 'f_gf_pretzels', productId: 'gf_pretzels', bay: 'bay2', row: 2, x: 1208, y: 486, w: 402, h: 146 },
  { frameId: 'f_spelt_crackers', productId: 'spelt_crackers', bay: 'bay2', row: 2, x: 1615, y: 492, w: 266, h: 136 },
  { frameId: 'f_corn_crackers', productId: 'corn_crackers', bay: 'bay2', row: 2, x: 1884, y: 494, w: 370, h: 134 },

  // ==================== BAY 3: PLANT MILKS, SPREADS & SNACKS (X: 2288..3456) ====================
  { frameId: 'f_oat_milk', productId: 'oat_milk', bay: 'bay3', row: 0, x: 2324, y: 94, w: 250, h: 145 },
  { frameId: 'f_almond_milk', productId: 'almond_milk', bay: 'bay3', row: 0, x: 2578, y: 94, w: 248, h: 145 },
  { frameId: 'f_soy_milk', productId: 'soy_milk', bay: 'bay3', row: 0, x: 2848, y: 94, w: 298, h: 145 },
  { frameId: 'f_coconut_milk', productId: 'coconut_milk', bay: 'bay3', row: 0, x: 3150, y: 94, w: 204, h: 145 },
  { frameId: 'f_pure_tahini', productId: 'pure_tahini', bay: 'bay3', row: 1, x: 2334, y: 324, w: 248, h: 112 },
  { frameId: 'f_pistachio_spread', productId: 'pistachio_spread', bay: 'bay3', row: 1, x: 2585, y: 324, w: 242, h: 112 },
  { frameId: 'f_peanut_butter', productId: 'peanut_butter', bay: 'bay3', row: 1, x: 2852, y: 320, w: 250, h: 116 },
  { frameId: 'f_berry_jam', productId: 'berry_jam', bay: 'bay3', row: 1, x: 3106, y: 324, w: 248, h: 112 },
  { frameId: 'f_protein_bars', productId: 'protein_bars', bay: 'bay3', row: 2, x: 2322, y: 514, w: 310, h: 116 },
  { frameId: 'f_corn_chips', productId: 'corn_chips', bay: 'bay3', row: 2, x: 2638, y: 486, w: 414, h: 144 },
  { frameId: 'f_trail_mix', productId: 'trail_mix', bay: 'bay3', row: 2, x: 3060, y: 492, w: 298, h: 138 },
];

// Smart contextual AI pairing rules (linked directly to real shelf products in the panorama!)
const AI_PAIRING_RULES = [
  {
    triggerKeywords: ['לזניה', 'דפי לזניה', 'lasagna', 'פסטה', 'pasta', 'spaghetti', 'lentil'],
    suggestionName: 'TOMATO SAUCE (רוטב עגבניות איטלקי)',
    category: 'רטבים ובישול',
    productId: 'tomato_sauce',
    reason: 'הוספת פסטה/לזניה לרשימה! במעבר 4ב ממש מתחת נמצא <strong>TOMATO SAUCE</strong> שמתאים במלואו לפרופיל שלך.',
  },
  {
    triggerKeywords: ['crisp oats', 'קריספ', 'דגנים', 'corn flakes', 'קורנפלקס'],
    suggestionName: 'OAT MILK (משקה שיבולת שועל ללא גלוטן)',
    category: 'משקאות צמחיים',
    productId: 'oat_milk',
    reason: 'זיהינו דגני בוקר ברשימה — בהמשך המעבר (אזור משקאות) יש <strong>OAT MILK</strong> ללא גלוטן ואגוזים.',
  },
  {
    triggerKeywords: ['rice cakes', 'פריכיות', 'pretzels', 'בייגלה', 'crackers'],
    suggestionName: 'PURE TAHINI (טחינה גולמית מלאה)',
    category: 'ממרחים',
    productId: 'pure_tahini',
    reason: 'חטיף פריך מצוין! באזור הממרחים בהמשך המעבר תמצאו <strong>PURE TAHINI</strong> טבעית וללא אלרגנים.',
  },
  {
    triggerKeywords: ['oats', 'שיבולת שועל'],
    suggestionName: 'BERRY JAM (קונפיטורת פירות יער)',
    category: 'ממרחים',
    productId: 'berry_jam',
    reason: 'תוספת נהדרת לשיבולת שועל — <strong>BERRY JAM</strong> נמצאת בהמשך המעבר ומתאימה לפרופיל שלך.',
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

  // Check if unknown/non-database product or still uncertain (yellow) before scanning
  if (!isScanned && product.alwaysUncertainUntilScanned) {
    const targetName = profile.members && profile.members.length > 0
      ? profile.members[0].name
      : 'פרופיל שלך';
    return {
      status: 'yellow',
      headline: `לא ידוע אם מתאים ל${targetName}`,
      detail: product.uncertainReason || 'המוצר אינו מופיע במסד הנתונים — מומלץ לסרוק את רשימת הרכיבים.',
      triggeredRestrictions: [],
    };
  }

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
