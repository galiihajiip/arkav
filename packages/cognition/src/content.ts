/**
 * Game content, bilingual. Pictures are emoji (render on every target platform, no download, no licence question).
 * Daily tasks are adapted from CogniCare's everyday-task game (game-based-rehab-system, owner permission) and rewritten as
 * ordered steps familiar in Indonesian homes. Steps carry prerequisites (`after`), so any order that respects them is
 * correct: putting on a shirt before or after socks are both right, socks before shoes is required.
 */
export type Lang = "id" | "en";
export interface Text { id: string; en: string }

export interface Picture { key: string; emoji: string; cat: "fruit" | "animal" | "home" | "transport"; name: Text }
export const PICTURES: Picture[] = [
  { key: "apple", emoji: "🍎", cat: "fruit", name: { id: "apel", en: "apple" } },
  { key: "banana", emoji: "🍌", cat: "fruit", name: { id: "pisang", en: "banana" } },
  { key: "grapes", emoji: "🍇", cat: "fruit", name: { id: "anggur", en: "grapes" } },
  { key: "orange", emoji: "🍊", cat: "fruit", name: { id: "jeruk", en: "orange" } },
  { key: "pear", emoji: "🍐", cat: "fruit", name: { id: "pir", en: "pear" } },
  { key: "watermelon", emoji: "🍉", cat: "fruit", name: { id: "semangka", en: "watermelon" } },
  { key: "cat", emoji: "🐱", cat: "animal", name: { id: "kucing", en: "cat" } },
  { key: "dog", emoji: "🐶", cat: "animal", name: { id: "anjing", en: "dog" } },
  { key: "chicken", emoji: "🐔", cat: "animal", name: { id: "ayam", en: "chicken" } },
  { key: "fish", emoji: "🐟", cat: "animal", name: { id: "ikan", en: "fish" } },
  { key: "cow", emoji: "🐮", cat: "animal", name: { id: "sapi", en: "cow" } },
  { key: "bird", emoji: "🐦", cat: "animal", name: { id: "burung", en: "bird" } },
  { key: "house", emoji: "🏠", cat: "home", name: { id: "rumah", en: "house" } },
  { key: "key", emoji: "🔑", cat: "home", name: { id: "kunci", en: "key" } },
  { key: "clock", emoji: "⏰", cat: "home", name: { id: "jam", en: "clock" } },
  { key: "umbrella", emoji: "☂️", cat: "home", name: { id: "payung", en: "umbrella" } },
  { key: "cup", emoji: "☕", cat: "home", name: { id: "cangkir", en: "cup" } },
  { key: "book", emoji: "📖", cat: "home", name: { id: "buku", en: "book" } },
  { key: "car", emoji: "🚗", cat: "transport", name: { id: "mobil", en: "car" } },
  { key: "bus", emoji: "🚌", cat: "transport", name: { id: "bus", en: "bus" } },
  { key: "bicycle", emoji: "🚲", cat: "transport", name: { id: "sepeda", en: "bicycle" } },
  { key: "motorbike", emoji: "🏍️", cat: "transport", name: { id: "motor", en: "motorbike" } },
  { key: "ship", emoji: "🚢", cat: "transport", name: { id: "kapal", en: "ship" } },
  { key: "train", emoji: "🚆", cat: "transport", name: { id: "kereta", en: "train" } },
];
export const pictureByKey = (k: string) => PICTURES.find((p) => p.key === k)!;

export interface DailyStep { key: string; emoji: string; text: Text; after: string[] }
export interface DailyTask { id: string; title: Text; steps: DailyStep[] }
const s = (key: string, emoji: string, idT: string, enT: string, after: string[] = []): DailyStep => ({ key, emoji, text: { id: idT, en: enT }, after });

export const DAILY_TASKS: DailyTask[] = [
  {
    id: "make_tea", title: { id: "Membuat teh manis", en: "Making sweet tea" },
    steps: [
      s("fill", "💧", "Isi panci dengan air", "Fill the pan with water"),
      s("boil", "🔥", "Rebus air sampai mendidih", "Boil the water", ["fill"]),
      s("teabag", "🍃", "Masukkan teh ke gelas", "Put the tea in the glass"),
      s("pour", "🫖", "Tuang air panas ke gelas", "Pour the hot water into the glass", ["boil", "teabag"]),
      s("sugar", "🥄", "Tambah gula, lalu aduk", "Add sugar and stir", ["pour"]),
      s("drink", "🍵", "Minum setelah hangat", "Drink once it is warm", ["sugar"]),
    ],
  },
  {
    id: "take_medicine", title: { id: "Minum obat", en: "Taking medicine" },
    steps: [
      s("wash", "🧼", "Cuci tangan", "Wash your hands"),
      s("read", "📋", "Baca nama obat dan jadwalnya", "Read the medicine name and schedule"),
      s("water", "🥛", "Siapkan segelas air", "Get a glass of water"),
      s("pill", "💊", "Ambil satu tablet", "Take out one tablet", ["wash", "read"]),
      s("swallow", "😮", "Minum obat dengan air", "Swallow it with water", ["pill", "water"]),
      s("note", "✅", "Tandai sudah minum obat", "Tick it off as taken", ["swallow"]),
    ],
  },
  {
    id: "get_dressed", title: { id: "Bersiap pergi", en: "Getting ready to go out" },
    steps: [
      s("shirt", "👕", "Pakai baju", "Put on your shirt"),
      s("trousers", "👖", "Pakai celana", "Put on your trousers"),
      s("socks", "🧦", "Pakai kaus kaki", "Put on your socks"),
      s("shoes", "👟", "Pakai sepatu", "Put on your shoes", ["socks", "trousers"]),
      s("lock", "🔑", "Kunci pintu", "Lock the door", ["shirt", "shoes"]),
    ],
  },
  {
    id: "wash_hands", title: { id: "Mencuci tangan", en: "Washing hands" },
    steps: [
      s("wet", "🚰", "Basahi tangan", "Wet your hands"),
      s("soap", "🧼", "Pakai sabun", "Put on soap", ["wet"]),
      s("rub", "👐", "Gosok tangan 20 detik", "Rub your hands for 20 seconds", ["soap"]),
      s("rinse", "💧", "Bilas dengan air", "Rinse with water", ["rub"]),
      s("dry", "🧻", "Keringkan dengan lap", "Dry with a towel", ["rinse"]),
    ],
  },
  {
    id: "cook_rice", title: { id: "Menanak nasi", en: "Cooking rice" },
    steps: [
      s("measure", "🍚", "Takar beras", "Measure the rice"),
      s("rinse", "💧", "Cuci beras", "Rinse the rice", ["measure"]),
      s("pot", "🍲", "Masukkan beras dan air ke penanak nasi", "Put rice and water in the rice cooker", ["rinse"]),
      s("switch", "🔌", "Tekan tombol masak", "Press the cook button", ["pot"]),
      s("wait", "⏳", "Tunggu sampai matang", "Wait until it is cooked", ["switch"]),
      s("serve", "🍽️", "Sajikan di piring", "Serve it on a plate", ["wait"]),
    ],
  },
];

/** Cards that belong to no task (distractors at higher levels). */
export const DAILY_DISTRACTORS: DailyStep[] = [
  s("x_umbrella", "☂️", "Buka payung", "Open the umbrella"),
  s("x_tv", "📺", "Nyalakan televisi", "Turn on the television"),
  s("x_phone", "📱", "Telepon teman", "Call a friend"),
  s("x_bed", "🛏️", "Rapikan tempat tidur", "Make the bed"),
  s("x_plant", "🪴", "Siram tanaman", "Water the plant"),
];

/** Stroop colours: names plus a swatch, ink shown on a dark card so yellow keeps its contrast. */
export interface Ink { key: string; hex: string; name: Text }
export const INKS: Ink[] = [
  { key: "red", hex: "#ef5350", name: { id: "MERAH", en: "RED" } },
  { key: "blue", hex: "#64b5f6", name: { id: "BIRU", en: "BLUE" } },
  { key: "green", hex: "#66bb6a", name: { id: "HIJAU", en: "GREEN" } },
  { key: "yellow", hex: "#ffee58", name: { id: "KUNING", en: "YELLOW" } },
];
