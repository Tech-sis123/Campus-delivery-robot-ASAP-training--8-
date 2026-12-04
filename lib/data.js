// Demo data. Rename vendors, change prices or add meeting points here.
// Prices are sample figures for the demo, not real vendor prices.

export const DELIVERY_FEE = 200;

export const VENDORS = [
  {
    id: "iya-moria",
    name: "Iya Moria",
    initials: "IM",
    color: "blue",
    tagline: "Rice, swallow, soups",
    about: "Rice, swallow and soups, near the Faculty of Engineering",
    minutes: 8,
    categories: ["Rice", "Swallow", "Protein", "Drinks"],
    menu: [
      { id: "jollof", name: "Jollof rice", note: "Party-style, smoky", price: 1000, category: "Rice" },
      { id: "fried-rice", name: "Fried rice", note: "With liver", price: 1000, category: "Rice" },
      { id: "dodo", name: "Fried plantain", note: "Dodo, 5 pieces", price: 500, category: "Rice" },
      { id: "moimoi", name: "Moi moi", note: "With egg", price: 700, category: "Rice" },
      { id: "amala", name: "Amala", note: "Two wraps", price: 600, category: "Swallow" },
      { id: "eba", name: "Eba", note: "Two wraps", price: 500, category: "Swallow" },
      { id: "egusi", name: "Egusi soup", note: "With ponmo", price: 800, category: "Swallow" },
      { id: "chicken", name: "Fried chicken", note: "One piece, spiced", price: 1500, category: "Protein" },
      { id: "beef", name: "Beef", note: "Two pieces", price: 600, category: "Protein" },
      { id: "fish", name: "Fried fish", note: "Titus, one piece", price: 1200, category: "Protein" },
      { id: "water", name: "Bottled water", note: "75cl", price: 300, category: "Drinks" },
      { id: "zobo", name: "Zobo", note: "Chilled, 50cl", price: 500, category: "Drinks" },
    ],
  },
  {
    id: "shopping-complex",
    name: "Shopping Complex",
    initials: "SC",
    color: "yellow",
    tagline: "Snacks, drinks, suya",
    about: "Quick bites and cold drinks from the Shopping Complex",
    minutes: 12,
    categories: ["Snacks", "Drinks"],
    menu: [
      { id: "suya", name: "Suya", note: "Beef, with onions and pepper", price: 1000, category: "Snacks" },
      { id: "meat-pie", name: "Meat pie", note: "Fresh today", price: 700, category: "Snacks" },
      { id: "puff-puff", name: "Puff-puff", note: "Six pieces", price: 300, category: "Snacks" },
      { id: "chin-chin", name: "Chin chin", note: "Small pack", price: 400, category: "Snacks" },
      { id: "malt", name: "Malt drink", note: "Can", price: 600, category: "Drinks" },
      { id: "yoghurt", name: "Yoghurt", note: "Chilled", price: 700, category: "Drinks" },
    ],
  },
  {
    id: "jaja-buka",
    name: "Jaja Hall Buka",
    initials: "JH",
    color: "pink",
    tagline: "Amala, beans, bread",
    about: "Hostel-style food, close to Jaja Hall",
    minutes: 15,
    categories: ["Food", "Drinks"],
    menu: [
      { id: "beans-bread", name: "Beans and bread", note: "Ewa agoyin style", price: 900, category: "Food" },
      { id: "amala-ewedu", name: "Amala and ewedu", note: "With gbegiri", price: 1100, category: "Food" },
      { id: "yam-egg", name: "Yam and egg sauce", note: "Boiled yam", price: 1000, category: "Food" },
      { id: "spaghetti", name: "Spaghetti", note: "Stir-fried", price: 900, category: "Food" },
      { id: "kunu", name: "Kunu", note: "50cl", price: 400, category: "Drinks" },
    ],
  },
];

export const DROP_POINTS = [
  { id: "engineering", name: "Faculty of Engineering", note: "Main entrance" },
  { id: "jaja", name: "Jaja Hall", note: "Porters' lodge" },
  { id: "moremi", name: "Moremi Hall", note: "Front gate" },
  { id: "library", name: "Main Library", note: "Ground floor steps" },
  { id: "senate", name: "Senate Building", note: "Car park side" },
];

export function naira(n) {
  return "₦" + Number(n || 0).toLocaleString("en-NG");
}
