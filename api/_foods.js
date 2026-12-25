// Typical values per 100 g of cooked or ready food, rounded, and the usual weight of one piece or bowl.
// The model says which food and how much; these numbers replace its guess for common foods.
// [words to look for, protein g, kcal, grams of one]. First match wins, so the longer names come first.
const FOODS = [
  ['peanut butter', 25, 590, 16], ['buttermilk|chaas|majjiga', 1, 20, 200], ['curd rice|dahi chawal', 3, 110, 250], ['lemon rice|pulihora', 3, 170, 200], ['biryani', 7, 160, 300], ['pulao', 4, 145, 250], ['fried rice', 4, 165, 250],
  ['masala dosa', 4, 170, 150], ['dosa', 4, 170, 90], ['idli', 4, 135, 45], ['uttapam', 5, 160, 120], ['upma', 3, 125, 200], ['poha', 2.5, 130, 180], ['pongal', 4, 130, 200], ['vada', 8, 290, 50],
  ['paratha', 7, 290, 80], ['chapati|roti|phulka', 9, 270, 35], ['naan', 9, 290, 90], ['puri|poori', 7, 330, 25], ['bread|toast', 8, 265, 28], ['rice', 2.7, 130, 150], ['oats', 3, 75, 200],
  ['sambar', 2.5, 60, 150], ['rasam', 1, 25, 150], ['rajma', 6, 115, 150], ['chole|chana|chickpea', 7, 140, 150], ['sprout', 8, 100, 80], ['dal|pappu|lentil', 5.5, 105, 150],
  ['egg white', 11, 52, 33], ['omelette|omelet', 11, 170, 90], ['egg', 12.5, 150, 50], ['chicken curry', 15, 160, 180], ['chicken', 27, 190, 120], ['mutton|lamb', 22, 250, 120], ['fish|prawn', 20, 150, 120], ['paneer', 18, 290, 80], ['soya|soy chunk', 17, 120, 100],
  ['peanut|groundnut', 25, 570, 30], ['almond|badam', 21, 580, 12], ['cashew', 18, 560, 15], ['curd|yogurt|dahi|perugu', 3.3, 62, 150], ['lassi', 2.5, 75, 250], ['milk', 3.3, 64, 200], ['tea|chai', 1, 40, 120], ['coffee', 1.2, 45, 120],
  ['banana', 1.1, 90, 110], ['apple', 0.3, 52, 160], ['orange', 0.9, 47, 130], ['mango', 0.8, 62, 200], ['guava', 2.5, 68, 120], ['papaya', 0.5, 43, 150], ['samosa', 5, 300, 90], ['biscuit', 7, 460, 8], ['chutney', 3, 120, 30],
].map(([words, ...n]) => [new RegExp(`(?<![a-z])(?:${words})s?(?![a-z])`, 'i'), ...n]);

export function typical({ name, count, unit, grams }) {
  const known = FOODS.find(([words]) => words.test(name));
  if (!known) return null;
  const [, protein, kcal, one] = known;
  // Counted in pieces, bowls or glasses: a weight far from the usual one is a slip.
  if (count > 0 && !/^(g|grams?|ml|kg)$/i.test(unit ?? '')) { const usual = count * one; if (grams < usual * 0.75 || grams > usual * 2.2) grams = usual; }
  return { grams: Math.round(grams), protein: Math.round((grams * protein) / 100), kcal: Math.round((grams * kcal) / 100) };
}
