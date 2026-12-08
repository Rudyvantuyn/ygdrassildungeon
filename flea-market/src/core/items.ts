/**
 * Everything that can stand on the shelf. Each item has a price (in coins at the market), the kinds it belongs to
 * (neighbours that share a kind make a combo) and, for some, a set it completes.
 */

export type Kind = 'kitchen' | 'toy' | 'tech' | 'book' | 'decor' | 'clothing' | 'old' | 'shiny' | 'broken' | 'music';

export type SetId = 'tea' | 'records' | 'chess' | 'reading' | 'cookware' | 'toybox' | 'camping' | 'outfit' | 'band';

export interface ItemDef {
  id: string;
  name: string;
  price: number;
  kinds: Kind[];
  set?: SetId;
  /** How often the morning market offers it (higher = more often). Starting stock uses the commonest. */
  rarity: 'common' | 'uncommon' | 'rare';
}

export const KIND_NAMES: Record<Kind, string> = {
  kitchen: 'Kitchen',
  toy: 'Toy',
  tech: 'Gadget',
  book: 'Book',
  decor: 'Decor',
  clothing: 'Clothing',
  old: 'Old',
  shiny: 'Shiny',
  broken: 'Broken',
  music: 'Music',
};

export const SETS: Record<SetId, { name: string; items: string[] }> = {
  tea: { name: 'Tea set', items: ['teapot', 'teacup', 'saucer'] },
  records: { name: 'Hi-fi corner', items: ['recordPlayer', 'vinyl'] },
  chess: { name: 'Chess set', items: ['chessboard', 'chessPieces'] },
  reading: { name: 'Reading nook', items: ['armchairCushion', 'readingLamp', 'novel'] },
  cookware: { name: 'Kitchen corner', items: ['fryingPan', 'ladle', 'apron'] },
  toybox: { name: 'Toy box', items: ['rockingHorse', 'ragDoll', 'buildingBlocks'] },
  camping: { name: 'Camping gear', items: ['lantern', 'compass', 'tent'] },
  outfit: { name: 'Sunday best', items: ['hat', 'scarf', 'jacket'] },
  band: { name: 'Garage band', items: ['guitar', 'snareDrum', 'microphone'] },
};

const list: ItemDef[] = [
  // Starting stock: cheap, ordinary things.
  { id: 'mug', name: 'Chipped mug', price: 1, kinds: ['kitchen', 'broken'], rarity: 'common' },
  { id: 'spoons', name: 'Odd spoons', price: 1, kinds: ['kitchen', 'shiny'], rarity: 'common' },
  { id: 'paperback', name: 'Paperback', price: 1, kinds: ['book'], rarity: 'common' },
  { id: 'teddy', name: 'Worn teddy', price: 2, kinds: ['toy', 'old'], rarity: 'common' },
  { id: 'marbles', name: 'Jar of marbles', price: 2, kinds: ['toy', 'shiny'], rarity: 'common' },
  { id: 'scarf', name: 'Knitted scarf', price: 2, kinds: ['clothing'], set: 'outfit', rarity: 'common' },
  { id: 'vase', name: 'Flower vase', price: 2, kinds: ['decor', 'kitchen'], rarity: 'common' },
  { id: 'cables', name: 'Box of cables', price: 1, kinds: ['tech', 'broken'], rarity: 'common' },
  { id: 'postcards', name: 'Old postcards', price: 1, kinds: ['old', 'decor'], rarity: 'common' },
  { id: 'teacup', name: 'Teacup', price: 2, kinds: ['kitchen', 'old'], set: 'tea', rarity: 'common' },
  { id: 'hat', name: 'Felt hat', price: 2, kinds: ['clothing', 'old'], set: 'outfit', rarity: 'common' },
  { id: 'cassette', name: 'Mixtape', price: 1, kinds: ['music', 'tech'], rarity: 'common' },
  // The morning market: better things, some that finish sets.
  { id: 'teapot', name: 'Teapot', price: 4, kinds: ['kitchen', 'old'], set: 'tea', rarity: 'uncommon' },
  { id: 'saucer', name: 'Saucer', price: 2, kinds: ['kitchen'], set: 'tea', rarity: 'uncommon' },
  { id: 'recordPlayer', name: 'Record player', price: 7, kinds: ['music', 'tech', 'old'], set: 'records', rarity: 'rare' },
  { id: 'vinyl', name: 'Vinyl record', price: 3, kinds: ['music'], set: 'records', rarity: 'uncommon' },
  { id: 'chessboard', name: 'Chessboard', price: 3, kinds: ['toy', 'old'], set: 'chess', rarity: 'uncommon' },
  { id: 'chessPieces', name: 'Chess pieces', price: 3, kinds: ['toy'], set: 'chess', rarity: 'uncommon' },
  { id: 'armchairCushion', name: 'Embroidered cushion', price: 3, kinds: ['decor', 'old'], set: 'reading', rarity: 'uncommon' },
  { id: 'readingLamp', name: 'Reading lamp', price: 4, kinds: ['decor', 'tech'], set: 'reading', rarity: 'uncommon' },
  { id: 'novel', name: 'Leather novel', price: 3, kinds: ['book', 'old'], set: 'reading', rarity: 'uncommon' },
  { id: 'camera', name: 'Film camera', price: 6, kinds: ['tech', 'old', 'shiny'], rarity: 'rare' },
  { id: 'pocketWatch', name: 'Pocket watch', price: 6, kinds: ['shiny', 'old'], rarity: 'rare' },
  { id: 'robot', name: 'Tin robot', price: 4, kinds: ['toy', 'shiny', 'old'], rarity: 'uncommon' },
  { id: 'radio', name: 'Broken radio', price: 2, kinds: ['tech', 'music', 'broken'], rarity: 'common' },
  { id: 'jacket', name: 'Leather jacket', price: 5, kinds: ['clothing', 'old'], set: 'outfit', rarity: 'uncommon' },
  { id: 'comics', name: 'Comic stack', price: 3, kinds: ['book', 'toy'], rarity: 'uncommon' },
  { id: 'mirror', name: 'Gilded mirror', price: 5, kinds: ['decor', 'shiny'], rarity: 'uncommon' },
  { id: 'gameConsole', name: 'Old game console', price: 6, kinds: ['tech', 'toy'], rarity: 'rare' },
  { id: 'guitar', name: 'Cracked guitar', price: 4, kinds: ['music', 'broken', 'old'], set: 'band', rarity: 'uncommon' },
  // More of the market (December 2026): new sets and odd things.
  { id: 'fryingPan', name: 'Cast-iron pan', price: 3, kinds: ['kitchen', 'old'], set: 'cookware', rarity: 'common' },
  { id: 'ladle', name: 'Soup ladle', price: 1, kinds: ['kitchen', 'shiny'], set: 'cookware', rarity: 'common' },
  { id: 'apron', name: 'Floral apron', price: 2, kinds: ['kitchen', 'clothing'], set: 'cookware', rarity: 'common' },
  { id: 'rockingHorse', name: 'Rocking horse', price: 5, kinds: ['toy', 'old'], set: 'toybox', rarity: 'uncommon' },
  { id: 'ragDoll', name: 'Rag doll', price: 2, kinds: ['toy', 'clothing'], set: 'toybox', rarity: 'common' },
  { id: 'buildingBlocks', name: 'Building blocks', price: 2, kinds: ['toy'], set: 'toybox', rarity: 'common' },
  { id: 'lantern', name: 'Storm lantern', price: 3, kinds: ['old', 'shiny'], set: 'camping', rarity: 'uncommon' },
  { id: 'compass', name: 'Brass compass', price: 4, kinds: ['shiny', 'old'], set: 'camping', rarity: 'uncommon' },
  { id: 'tent', name: 'Patched tent', price: 3, kinds: ['broken', 'clothing'], set: 'camping', rarity: 'uncommon' },
  { id: 'snareDrum', name: 'Snare drum', price: 4, kinds: ['music'], set: 'band', rarity: 'uncommon' },
  { id: 'microphone', name: 'Old microphone', price: 3, kinds: ['music', 'tech', 'shiny'], set: 'band', rarity: 'uncommon' },
  { id: 'typewriter', name: 'Typewriter', price: 6, kinds: ['tech', 'old', 'book'], rarity: 'rare' },
  { id: 'globe', name: 'Desk globe', price: 4, kinds: ['decor', 'old', 'book'], rarity: 'uncommon' },
  { id: 'clock', name: 'Cuckoo clock', price: 5, kinds: ['decor', 'old', 'broken'], rarity: 'uncommon' },
  { id: 'trainSet', name: 'Model train', price: 7, kinds: ['toy', 'tech', 'shiny'], rarity: 'rare' },
  { id: 'sneakers', name: 'Retro sneakers', price: 3, kinds: ['clothing', 'toy'], rarity: 'common' },
  { id: 'cookbook', name: 'Grandma\'s cookbook', price: 2, kinds: ['book', 'kitchen', 'old'], rarity: 'common' },
  { id: 'calculator', name: 'Pocket calculator', price: 2, kinds: ['tech'], rarity: 'common' },
  { id: 'candlesticks', name: 'Silver candlesticks', price: 5, kinds: ['decor', 'shiny', 'old'], rarity: 'uncommon' },
  { id: 'jigsaw', name: 'Jigsaw (piece missing)', price: 1, kinds: ['toy', 'broken'], rarity: 'common' },
  { id: 'umbrella', name: 'Broken umbrella', price: 1, kinds: ['clothing', 'broken'], rarity: 'common' },
  { id: 'goldRing', name: 'Gold ring', price: 9, kinds: ['shiny', 'clothing'], rarity: 'rare' },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(list.map((d) => [d.id, d]));
export const ITEM_LIST = list;

/** The stock a new run starts with: two of each of a few ordinary things. */
export const STARTING_STOCK = ['mug', 'mug', 'spoons', 'paperback', 'paperback', 'teddy', 'marbles', 'scarf', 'vase', 'cables', 'postcards', 'teacup', 'hat', 'cassette'];
