const categories = [
  "Obst & Gemüse",
  "Milch & Kühlung",
  "Backwaren",
  "Getränke",
  "Vorrat",
  "Haushalt",
  "Sonstiges",
];
function category(item) {
  if (item.category) return item.category;
  const index = [
    /apfel|äpfel|banan|beer|tomat|salat|gurke|kartoff|obst|zwiebel|paprika/i,
    /milch|käse|eier|joghurt|butter|quark/i,
    /brot|brötchen|toast/i,
    /wasser|saft|tee|kaffee/i,
    /nudel|reis|mehl|zucker|pasta/i,
    /papier|seife|spül|wasch/i,
  ].findIndex((re) => re.test(item.title));
  return categories[index] ?? "Sonstiges";
}
export { categories, category };
