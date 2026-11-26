/* ==========================================================================
   NORAS KOKKESKOLE - APPLICATION LOGIC & AUDIO SYNTHESIZER
   ========================================================================== */

// SAFE STORAGE HELPERS (QuotaExceededError & corrupted data hardened)
function safeGetStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Gracefully ignore QuotaExceededError / private mode storage blocks
  }
}

function safeRemoveStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function loadStars() {
  const raw = safeGetStorage('noras_stars');
  if (raw === null) return 3;
  const trimmed = String(raw).trim();
  if (!/^-?\d+$/.test(trimmed)) return 0;
  const parsed = parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

function loadJsonStorage(key, fallback) {
  const raw = safeGetStorage(key);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

// STATE MANAGEMENT
const state = {
  stars: loadStars(),
  currentView: 'home', // home | ingredients | cooking | badges
  currentRecipe: 'pizza',
  currentStepIndex: 0,
  portionMultiplier: 1, // 1 | 2
  timerInterval: null,
  timerSeconds: 1800,
  timerInitialSeconds: 1800,
  timerRunning: false,
  timerFinished: false,
  quizAnswered: false,
  wakeLockSentinel: null,
  toastTimeout: null,
  checklist: loadJsonStorage('noras_checklist_v2', {}),
  completedRecipes: loadJsonStorage('noras_completed_recipes_v2', {})
};

// RECIPE DATA STRUCTURE WITH DEDICATED GOOGLE FLOW / PIXAR ASSETS
const recipeData = {
  pizza: {
    id: 'pizza',
    title: 'Noras Hjemmelavede Pizza 🍕',
    subtitle: 'Lær at lave dej fra bunden, hæve den og bage den sprød!',
    ingredients: [
      { id: 'yeast', name: '25g Frisk Gær (eller 1 tsk tørgær)', img: 'assets/ingrediens_yeast.jpg' },
      { id: 'water', name: '2 dl Lunkent Vand (ca. 37°C)', img: 'assets/ingrediens_water.jpg' },
      { id: 'flour_oil_salt', name: '3 kopper Mel, 1 spsk Olie & 1 tsk Salt', img: 'assets/ingrediens_flour_salt_oil.jpg' },
      { id: 'sauce', name: '3 spiseskefulde Tomatsauce', img: 'assets/Bowl_with_tomato_sauce_spoon_202607221138.jpeg' },
      { id: 'cheese', name: '2 kopper Revet Mozzarella Ost', img: 'assets/Bowl_filled_with_mozzarella_cheese_202607221138.jpeg' },
      { id: 'topping', name: 'Favorit-fyld (Pepperoni / Skinke)', img: 'assets/Bowls_filled_with_toppings_2K_202607221137.jpeg' }
    ],
    steps: [
      {
        num: 1,
        title: 'Vask hænderne godt! 🧼',
        text: 'Før vi rører ved dejen, skal vi vaske hænder med varmt vand og sæbe. Tæl langsomt til 20 mens du vasker boblerne væk!',
        hasTimer: true,
        timerSeconds: 20,
        mathHint: '💡 Tæl: 1, 2, 3... helt til 20!',
        mediaType: 'video',
        mediaSrc: 'assets/Child_hands_washing_with_soap_202607221138.mp4',
        icon: '🧼'
      },
      {
        num: 2,
        title: 'Opløs gæren i lunkent vand 🥣',
        text: 'Hæld 2 dl lunkent vand i skålen. Vandet skal mærkes rart mod dit håndled (ca. 37°C - ikke for varmt!). Smuldr gæren i vandet og rør med en ske, indtil gæren er smeltet.',
        mathHint: '💡 Tæl 2 deciliter vand op i målebægeret.',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_crumbling_yeast_in_bowl_202607221143.mp4',
        icon: '🥣'
      },
      {
        num: 3,
        title: 'Tilsæt olie, salt og mel 🌾',
        text: 'Hæld 1 spiseskefuld olie og 1 teskefuld salt i vandet. Tilsæt derefter 3 kopper hvedemel – én kop ad gangen, mens du rører.',
        mathHint: '💡 Tæl kopperne mel: 1... 2... 3 kopper!',
        mediaType: 'image',
        mediaSrc: 'assets/ingrediens_flour_salt_oil.jpg',
        icon: '🌾'
      },
      {
        num: 4,
        title: 'Ælt dejen med hænderne 👐',
        text: 'Drys lidt mel på bordet. Tryk, fold og ælt dejen på bordet med dine hænder i 3 minutter, til den bliver en blød og glat dejbold!',
        mathHint: '💡 Ælt i 3 minutter til dejen slip-klistrer fra bordet!',
        mediaType: 'video',
        mediaSrc: 'assets/Child_hands_kneading_pizza_dough_202607221143.mp4',
        icon: '👐'
      },
      {
        num: 5,
        title: 'Hævetid! (Dejen skal vokse) ⏳',
        text: 'Læg dejen tilbage i skålen og læg et viskestykke over. Sæt timeren på 30 minutter og se gæren trylle dejen dobbelt så stor!',
        hasTimer: true,
        timerMinutes: 30,
        mathHint: '💡 30 minutters hævetid giver en dejlig luftig bund!',
        mediaType: 'video',
        mediaSrc: 'assets/Dough_ball_expanding_in_bowl_202607221143.mp4',
        icon: '⏳'
      },
      {
        num: 6,
        title: 'Tænd ovnen & Rul dejen ud 🫓🔥',
        text: 'Spørg en voksen om at tænde ovnen på 225°C varmluft NU, så den bliver rødglødende varm! Rul derefter din dej ud på et stykke bagepapir til den er rund som en sol.',
        mathHint: '⚠️ Vigtigt: Ovnen skal tændes nu, så den er varm!',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_kneading_pizza_dough_1080p_202607221138.mp4',
        icon: '🫓'
      },
      {
        num: 7,
        title: 'Smør tomatsauce på 🍅',
        text: 'Brug bagsiden af en stor ske. Tag 3 spiseskefulde tomatsauce og smør det ud i runde cirkler fra midten. Gem 1 cm kant uden sauce til skorpen!',
        mathHint: '💡 Tæl skefulde: 1... 2... 3 skefulde!',
        mediaType: 'video',
        mediaSrc: 'assets/Spoon_spreading_sauce_on_pizza_202607221138.mp4',
        icon: '🍅'
      },
      {
        num: 8,
        title: 'Drys ost og læg fyld 🧀',
        text: 'Drys osten ud over pizzaen som hvid og gul sne. Læg derefter dit yndlingsfyld ovenpå osten.',
        mathHint: '💡 Kan du lægge 6 stykker skinke eller pepperoni på pizzaen?',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_sprinkling_cheese_on_pizza_202607221138.mp4',
        icon: '🥓'
      },
      {
        num: 9,
        title: 'Spørg en voksen om hjælp! 👨‍👩‍👧',
        text: 'Ovnen er nu 225°C varm! Ræk op og spørg en voksen om at bære bagepladen med pizzaen ind i den varme ovn.',
        mathHint: '⚠️ Husk: Kun voksne bærer bagepladen ind i den varme ovn!',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_putting_pizza_in_oven_202607221138.mp4',
        icon: '🔥'
      },
      {
        num: 10,
        title: 'Bage-tid i ovnen! ⏱️',
        text: 'Pizzaen skal bage i ca. 10 minutter, indtil osten bobler og skorpen bliver gylden og sprød.',
        hasTimer: true,
        timerMinutes: 10,
        mediaType: 'video',
        mediaSrc: 'assets/Pizza_baking_inside_oven_1080p_202607221138.mp4',
        icon: '🍕'
      },
      {
        num: 11,
        title: 'Velbekomme, Nora! 🎉',
        text: 'Du har lavet en hel pizza fra bunden med ægte hjemmelavet dej! Skær den ud i trekanter og nyd dit sprøde mesterværk!',
        mathHint: '💡 Hvis du skærer pizzaen på tværs, får du 8 lækre stykker!',
        mediaType: 'video',
        mediaSrc: 'assets/Pizza_cutter_slicing_hot_pizza_202607221138.mp4',
        icon: '🌟',
        isFinal: true
      }
    ]
  },
  pancakes: {
    id: 'pancakes',
    title: 'Noras Lækre Pandekager 🥞',
    subtitle: 'Pisk dejen skummende, lad den hvile og steg gyldne pandekager!',
    ingredients: [
      { id: 'eggs', name: '3 Økologiske Æg', img: 'assets/3_brown_eggs_carton_2K_202607242300.jpeg' },
      { id: 'milk', name: '4 dl Frisk Mælk', img: 'assets/Glass_milk_pitcher_filled_milk_202607242300.jpeg' },
      { id: 'flour_sugar', name: '2 kopper Mel, 1 spsk Sukker & 1 knivspids Salt', img: 'assets/ingrediens_flour_salt_oil.jpg' },
      { id: 'butter', name: '2 spsk Smør til stegning', img: 'assets/Butter_on_ceramic_plate_2K_202607242300.jpeg' },
      { id: 'jam', name: 'Jordbærsyltetøj eller Sukker', img: 'assets/Jar_of_strawberry_jam_2K_202607242300.jpeg' }
    ],
    steps: [
      {
        num: 1,
        title: 'Vask hænderne godt! 🧼',
        text: 'Før vi pisker dejen, skal vi vaske hænder grundigt med varmt vand og sæbe. Tæl til 20 mens du vasker!',
        hasTimer: true,
        timerSeconds: 20,
        mathHint: '💡 Tæl: 1, 2, 3... helt til 20!',
        mediaType: 'video',
        mediaSrc: 'assets/Child_hands_washing_with_soap_202607221138.mp4',
        icon: '🧼'
      },
      {
        num: 2,
        title: 'Slå 3 æg ud i skålen 🥚',
        text: 'Slå forsigtigt de 3 æg ud i en stor skål. Pisk dem godt igennem med et piskeris, til æggene skummer rødt og gult!',
        mathHint: '💡 Tæl æggene når du slår dem ud: 1... 2... 3 æg!',
        mediaType: 'video',
        mediaSrc: 'assets/Child_hands_cracking_eggs_bowl_202607242301.mp4',
        icon: '🥚'
      },
      {
        num: 3,
        title: 'Tilsæt mælk, sukker og salt 🥛',
        text: 'Mål 4 dl mælk op i målebægeret. Hæld mælken i skålen sammen med 1 spiseskefuld sukker og en lille knivspids salt.',
        mathHint: '💡 Mål 4 deciliter mælk op i målebægeret.',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_pouring_milk_flour_bowl_202607242301.mp4',
        icon: '🥛'
      },
      {
        num: 4,
        title: 'Pisk melet i lidt ad gangen 🌾',
        text: 'Mål 2 kopper mel op. Hæld melet i skålen lidt ad gangen, mens du pisker flittigt, til alle klumper forsvinder og dejen er helt glat!',
        mathHint: '💡 Tæl 2 kopper mel.',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_pouring_milk_flour_bowl_202607242301.mp4',
        icon: '🌾'
      },
      {
        num: 5,
        title: 'Hviletid for dejen! (10 min) ⏳',
        text: 'Stil skålen med pandekagedej på bordet i 10 minutter. Så når melet at opsuge mælken, så pandekagerne bliver super bløde!',
        hasTimer: true,
        timerMinutes: 10,
        mathHint: '💡 10 minutters hvile gør dejen jævn og lækker!',
        mediaType: 'video',
        mediaSrc: 'assets/Pancake_batter_resting_in_bowl_202607242303.mp4',
        icon: '⏳'
      },
      {
        num: 6,
        title: 'Spørg en voksen om komfuret! 👨‍👩‍👧🔥',
        text: 'Komfuret og panden bliver MEGET varme. Spørg en voksen om at tænde komfuret på medium varme og smelte 1 tsk smør på panden.',
        mathHint: '⚠️ Husk: Kun voksne styrer det varme komfur!',
        mediaType: 'image',
        mediaSrc: 'assets/Butter_on_ceramic_plate_2K_202607242300.jpeg',
        icon: '🔥'
      },
      {
        num: 7,
        title: 'Hæld 1 øse dej på panden 🥄',
        text: 'Tag en stor suppeøse. Hæld 1 fuld øse pandekagedej midt på den varme pande og drej panden lidt, så dejen bliver en stor fin cirkel.',
        mathHint: '💡 1 suppeøse giver 1 flot rund pandekage!',
        mediaType: 'video',
        mediaSrc: 'assets/Batter_sizzling_in_frying_pan_202607242301.mp4',
        icon: '🍳'
      },
      {
        num: 8,
        title: 'Vend pandekagen! 🔄',
        text: 'Når pandekagen danner små bobler ovenpå og kanten bliver fin og gylden, skubber I forsigtigt en paletkniv ind under og vender den!',
        mathHint: '💡 Steg 1 minut på hver side!',
        mediaType: 'video',
        mediaSrc: 'assets/Batter_sizzling_in_frying_pan_202607242301.mp4',
        icon: '🔄'
      },
      {
        num: 9,
        title: 'Smør syltetøj & nyd! 🎉',
        text: 'Læg den varme gyldne pandekage på en tallerken. Smør et lækkert lag jordbærsyltetøj ud på pandekagen og rul den sammen til et pølserør!',
        mathHint: '💡 Rul pandekagen stramt fra kanten og ind!',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_spreading_jam_pancake_1080p_202607242303.mp4',
        icon: '🌟',
        isFinal: true
      }
    ]
  },
  chocolate_cake: {
    id: 'chocolate_cake',
    title: 'Noras Lækre Chokoladekage 🍫',
    subtitle: 'Rør en luftig chokoladedej, bag i ovnen og pynt med glade farver!',
    ingredients: [
      { id: 'butter', name: '100g Blødt Smør', img: 'assets/Butter_on_ceramic_plate_2K_202607242300.jpeg' },
      { id: 'sugar', name: '2 kopper Sukker', img: 'assets/ingrediens_flour_salt_oil.jpg' },
      { id: 'eggs', name: '2 Økologiske Æg', img: 'assets/3_brown_eggs_carton_2K_202607242300.jpeg' },
      { id: 'milk', name: '2 dl Frisk Mælk', img: 'assets/Glass_milk_pitcher_filled_milk_202607242300.jpeg' },
      { id: 'flour_cocoa', name: '3 kopper Mel, 4 spsk Kakao & 2 tsk Bagepulver', img: 'assets/Bowl_filled_with_cocoa_powder_202607250854.jpeg' },
      { id: 'sprinkles', name: 'Chokoladeglasur & Kulørt Krymmel', img: 'assets/Bowl_of_sprinkles_and_frosting_202607250854.jpeg' }
    ],
    steps: [
      {
        num: 1,
        title: 'Vask hænderne godt! 🧼',
        text: 'Før vi rører kagedejen sammen, skal vi vaske hænder med varmt vand og sæbe. Tæl til 20 mens du vasker!',
        hasTimer: true,
        timerSeconds: 20,
        mathHint: '💡 Tæl: 1, 2, 3... helt til 20!',
        mediaType: 'video',
        mediaSrc: 'assets/Child_hands_washing_with_soap_202607221138.mp4',
        icon: '🧼'
      },
      {
        num: 2,
        title: 'Tænd ovnen & smør formen 🥣🔥',
        text: 'Spørg en voksen om at tænde ovnen på 180°C varmluft. Smør derefter en rund kageform med en lille smule blødt smør.',
        mathHint: '⚠️ Husk: En voksen tænder ovnen på 180°C!',
        mediaType: 'image',
        mediaSrc: 'assets/Cake_baking_pan_butter_2K_202607250854.jpeg',
        icon: '🔥'
      },
      {
        num: 3,
        title: 'Pisk smør og sukker luftigt 🧈',
        text: 'Hæld 100g blødt smør og 2 kopper sukker i skålen. Pisk det godt sammen med elpiskere eller piskeris, til det bliver helt blødt og lyst!',
        mathHint: '💡 Tæl 2 kopper sukker op i skålen.',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_whisking_butter_sugar_1080p_202607250855.mp4',
        icon: '🧈'
      },
      {
        num: 4,
        title: 'Tilsæt æg og mælk 🥛🥚',
        text: 'Slå de 2 æg ud i skålen ét ad gangen. Hæld derefter 2 dl frisk mælk i og pisk dejen godt igennem.',
        mathHint: '💡 Tæl æggene: 1... 2 æg!',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_mixing_chocolate_batter_1080p_202607250855.mp4',
        icon: '🥛'
      },
      {
        num: 5,
        title: 'Sigt kakao, mel og bagepulver i 🌾🍫',
        text: 'Hæld 3 kopper mel, 4 spiseskefulde mørkt kakaopulver og 2 teskefulde bagepulver i skålen. Rør det hele sammen til dejen bliver helt mørkebrun og lækker!',
        mathHint: '💡 Tæl 4 store skefulde kakaopulver!',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_mixing_chocolate_batter_1080p_202607250855.mp4',
        icon: '🍫'
      },
      {
        num: 6,
        title: 'Hæld dejen i kageformen 🥧',
        text: 'Hæld den lækre mørke chokoladedej over i kageformen. Brug en dejskraber til at få det sidste dej ud af skålen!',
        mathHint: '💡 Glat overfladen ud så kagen bliver helt lige.',
        mediaType: 'video',
        mediaSrc: 'assets/Chocolate_cake_batter_poured_pan_202607250854.mp4',
        icon: '🥧'
      },
      {
        num: 7,
        title: 'Bag kagen i ovnen! (25 min) ⏱️🔥',
        text: 'Spørg en voksen om at sætte kagen midt i den varme ovn. Sæt timeren på 25 minutter og se kagen hæve op!',
        hasTimer: true,
        timerMinutes: 25,
        mathHint: '💡 25 minutters bagetid gør kagen dejlig svampet!',
        mediaType: 'video',
        mediaSrc: 'assets/Chocolate_cake_rising_in_oven_202607250855.mp4',
        icon: '🔥'
      },
      {
        num: 8,
        title: 'Pynt med glasur & krymmel! 🎉',
        text: 'Når kagen er afkølet, smører I et lækkert lag chokoladeglasur på toppen og drysser kulørt festkrymmel ud over! Velbekomme!',
        mathHint: '💡 Drys festkrymmel over hele kagen!',
        mediaType: 'video',
        mediaSrc: 'assets/Hands_spreading_frosting_on_cake_202607250854.mp4',
        icon: '🌟',
        isFinal: true
      }
    ]
  }
};

// AUDIO SYNTHESIZER (Web Audio API)
class SoundFX {
  constructor() {
    this.ctx = null;
  }
  
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  playClick() {
    this.init();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(400, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }

  playPop() {
    this.init();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, this.ctx.currentTime + 0.05);
    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.05);
  }

  playChime() {
    this.init();
    [880, 1108.73, 1318.51, 1760].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + i * 0.08);
      gain.gain.setValueAtTime(0.25, this.ctx.currentTime + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + i * 0.08 + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(this.ctx.currentTime + i * 0.08);
      osc.stop(this.ctx.currentTime + i * 0.08 + 0.25);
    });
  }

  playSuccess() {
    this.init();
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, index) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + index * 0.1);
      gain.gain.setValueAtTime(0.3, this.ctx.currentTime + index * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + index * 0.1 + 0.2);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(this.ctx.currentTime + index * 0.1);
      osc.stop(this.ctx.currentTime + index * 0.1 + 0.2);
    });
  }

  playFanfare() {
    this.init();
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.2, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.12 + 0.4);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.4);
    });
  }
}

const sounds = new SoundFX();

// HIGH-QUALITY DANISH WEBSPEECH VOICEOVER MANAGER (100% FREE & NATIVE)
class VoiceoverManager {
  constructor() {
    this.synth = window.speechSynthesis;
    this.danishVoice = null;
    this.initVoices();
  }

  initVoices() {
    if (!this.synth) return;
    const findVoice = () => {
      const voices = this.synth.getVoices();
      this.danishVoice = voices.find(v => v.lang.includes('da-DK') || v.lang.includes('da_DK') || v.lang.startsWith('da')) || null;
    };

    findVoice();
    if (this.synth.onvoiceschanged !== undefined) {
      this.synth.onvoiceschanged = findVoice;
    }
  }

  stop() {
    if (this.synth && this.synth.speaking) {
      this.synth.cancel();
    }
    const btn = document.getElementById('speechBtn');
    if (btn) {
      btn.classList.remove('speaking');
      btn.innerHTML = '🔊 Læs Højt for Mig!';
    }
  }

  toggleSpeak(text) {
    if (!this.synth) {
      showToast('⚠️ Din browser understøtter ikke indbygget oplæsning.');
      return;
    }

    if (this.synth.speaking) {
      this.stop();
      return;
    }

    this.stop();
    const utterance = new SpeechSynthesisUtterance(text);

    if (this.danishVoice) {
      utterance.voice = this.danishVoice;
    }
    utterance.lang = 'da-DK';
    utterance.rate = 0.92;
    utterance.pitch = 1.08;

    const btn = document.getElementById('speechBtn');

    utterance.onstart = () => {
      if (btn) {
        btn.classList.add('speaking');
        btn.innerHTML = '🛑 Stop Oplæsning';
      }
    };

    utterance.onend = () => {
      if (btn) {
        btn.classList.remove('speaking');
        btn.innerHTML = '🔊 Læs Højt for Mig!';
      }
    };

    utterance.onerror = () => {
      this.stop();
    };

    this.synth.speak(utterance);
  }
}

const voiceover = new VoiceoverManager();

// NON-BLOCKING IN-APP TOAST
function showToast(message, durationMs = 3200) {
  const el = document.getElementById('kitchenToast');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  if (state.toastTimeout) clearTimeout(state.toastTimeout);
  state.toastTimeout = setTimeout(() => {
    el.hidden = true;
  }, durationMs);
}

// SCREEN WAKE LOCK (Keep iPad/Phone awake in the kitchen)
async function toggleWakeLock() {
  sounds.playClick();
  if (!('wakeLock' in navigator) || !navigator.wakeLock) {
    showToast('ℹ️ Skærm-vågen understøttes ikke i denne browser.');
    return;
  }

  try {
    if (state.wakeLockSentinel) {
      await state.wakeLockSentinel.release();
      state.wakeLockSentinel = null;
      updateWakeLockButton();
      showToast('🌙 Skærm-lås slået fra');
    } else {
      state.wakeLockSentinel = await navigator.wakeLock.request('screen');
      state.wakeLockSentinel.addEventListener('release', () => {
        state.wakeLockSentinel = null;
        updateWakeLockButton();
      });
      updateWakeLockButton();
      showToast('☀️ Skærmen holdes vågen mens du laver mad!');
    }
  } catch {
    showToast('⚠️ Kunne ikke aktivere skærm-vågen lige nu.');
  }
}

function updateWakeLockButton() {
  const btn = document.getElementById('wakeLockBtn');
  if (!btn) return;
  const active = Boolean(state.wakeLockSentinel);
  btn.classList.toggle('active', active);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  btn.textContent = active ? '☀️ Skærm holdes vågen' : '☀️ Hold skærm vågen';
}

// SMART NEXT-STEP MEDIA PRELOADER (avoids downloading all 20 videos upfront)
function preloadNextStepMedia(recipeId, currentStepIdx) {
  const recipe = recipeData[recipeId];
  if (!recipe) return;
  const nextStep = recipe.steps[currentStepIdx + 1];
  if (!nextStep || !nextStep.mediaSrc) return;

  if (nextStep.mediaType === 'video') {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.src = nextStep.mediaSrc;
    v.muted = true;
  } else {
    const img = new Image();
    img.decoding = 'async';
    img.src = nextStep.mediaSrc;
  }
}

// PORTION SCALING & SHOPPING LIST HELPERS
function scaleIngredientText(text, multiplier) {
  if (!multiplier || multiplier === 1) return text;
  return text.replace(
    /(\d+(?:[.,]\d+)?)(?=\s*(?:g\b|dl\b|kopper|kop\b|spsk|tsk|spiseskefulde|teskefulde|knivspids|Økologiske\s+Æg|Æg))/gi,
    (match) => {
      const num = parseFloat(match.replace(',', '.'));
      if (!Number.isFinite(num)) return match;
      const scaled = num * multiplier;
      return Number.isInteger(scaled) ? String(scaled) : String(scaled).replace('.', ',');
    }
  );
}

function getChecklistKey(recipeId, ingId) {
  return `${recipeId}:${ingId}`;
}

function setPortionMultiplier(mult) {
  sounds.playClick();
  state.portionMultiplier = mult === 2 ? 2 : 1;
  openIngredients(state.currentRecipe);
}

function speakIngredients(recipeId) {
  const recipe = recipeData[recipeId];
  if (!recipe) return;
  const items = recipe.ingredients.map((ing) => scaleIngredientText(ing.name, state.portionMultiplier));
  const intro = state.portionMultiplier === 2 ? 'Til dobbelt portion skal du bruge: ' : 'Du skal bruge: ';
  voiceover.toggleSpeak(`${intro}${items.join('. ')}.`);
}

async function copyShoppingList(recipeId) {
  sounds.playClick();
  const recipe = recipeData[recipeId];
  if (!recipe) return;

  const missing = recipe.ingredients.filter((ing) => !state.checklist[getChecklistKey(recipeId, ing.id)]);
  const targetList = missing.length > 0 ? missing : recipe.ingredients;
  const label = missing.length > 0 ? 'Mangler til' : 'Indkøbsliste til';
  const portionLabel = state.portionMultiplier === 2 ? ' (2x dobbelt portion)' : '';
  const text = `${label} ${recipe.title}${portionLabel}:\n` +
    targetList.map((ing) => `- ${scaleIngredientText(ing.name, state.portionMultiplier)}`).join('\n');

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(`📋 Indkøbsliste (${targetList.length} ting) kopieret!`);
      return;
    }
  } catch {
    // Fallback below
  }
  showToast(`📋 ${targetList.length} ingredienser klar i listen!`);
}

function clearActiveTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
  state.timerRunning = false;
  state.timerFinished = false;
}

function updateNavAriaCurrent() {
  const map = {
    home: 'navHome',
    ingredients: 'navCook',
    cooking: 'navCook',
    badges: 'navBadges'
  };
  ['navHome', 'navCook', 'navBadges'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (map[state.currentView] === id) {
      el.setAttribute('aria-current', 'page');
    } else {
      el.removeAttribute('aria-current');
    }
  });
}

function scrollMainToTop() {
  const main = document.getElementById('mainView');
  if (main) main.scrollTop = 0;
}

// INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
  updateStarDisplay();
  updateNavAriaCurrent();
  renderHome();
});

function updateStarDisplay() {
  const safeStars = Number.isFinite(state.stars) && state.stars >= 0 ? Math.floor(state.stars) : 0;
  state.stars = safeStars;
  const el = document.getElementById('starCount');
  if (el) el.innerText = safeStars;
  safeSetStorage('noras_stars', safeStars);
}

function addStars(num) {
  state.stars += num;
  updateStarDisplay();
}

// ROUTING & VIEW RENDERERS
function goHome() {
  voiceover.stop();
  clearActiveTimer();
  sounds.playClick();
  state.currentView = 'home';
  updateNavAriaCurrent();
  renderHome();
  scrollMainToTop();
}

function renderHome() {
  const isPancakesUnlocked = state.stars >= 3;
  const isCakeUnlocked = state.stars >= 6;

  const main = document.getElementById('mainView');
  main.innerHTML = `
    <div class="hero-banner">
      <div class="hero-text">
        <h2>Hej Nora! 👋</h2>
        <p>Er du klar til at lave lækker mad fra bunden i dag?</p>
        <button class="hero-btn" onclick="openIngredients('pizza')">Start Pizza-eventyr 🍕</button>
      </div>
      <img src="assets/hero_pizza.jpg" alt="Glad pizza" class="custom-hero-img" decoding="async" fetchpriority="high" width="220" height="220">
    </div>

    <div class="section-title">
      <span>📖</span> Vælg hvad du vil lave:
    </div>

    <div class="recipes-grid">
      <!-- PIZZA (Unlocked) -->
      <div class="recipe-card active-card" onclick="openIngredients('pizza')">
        <div class="recipe-img-box">
          <img src="assets/hero_pizza.jpg" alt="Pizza" class="custom-card-img" decoding="async" loading="eager" width="300" height="180">
        </div>
        <div class="recipe-title">Sprød Pizza fra Bunden</div>
        <div class="recipe-tags">
          <span class="tag">⏱️ 45 min (inkl. hævning)</span>
          <span class="tag">⭐ Superkok</span>
        </div>
        <button class="start-recipe-btn">Start Nu ✨</button>
      </div>

      <!-- PANCAKES (Unlocked if >= 3 stars) -->
      ${isPancakesUnlocked ? `
        <div class="recipe-card active-card" onclick="openIngredients('pancakes')">
          <div class="recipe-img-box">
            <img src="assets/hero_pancake.jpg" alt="Pandekager" class="custom-card-img" decoding="async" loading="eager" width="300" height="180">
          </div>
          <div class="recipe-title">Lækre Pandekager</div>
          <div class="recipe-tags">
            <span class="tag">⏱️ 20 min</span>
            <span class="tag">⭐ Låst Op!</span>
          </div>
          <button class="start-recipe-btn" style="background: var(--primary-pink); box-shadow: 0 4px 0px #C53030;">Start Nu 🥞</button>
        </div>
      ` : `
        <div class="recipe-card locked-card" onclick="soundLocked()">
          <span class="lock-badge">🔒 Låses op ved 3 ⭐</span>
          <div class="recipe-img-box">
            <img src="assets/hero_pancake.jpg" alt="Pandekager" class="custom-card-img" style="filter: grayscale(60%);" decoding="async" loading="lazy" width="300" height="180">
          </div>
          <div class="recipe-title">Lækre Pandekager</div>
          <div class="recipe-tags">
            <span class="tag">⏱️ 20 min</span>
            <span class="tag">⭐ Kræver 3 stjerner</span>
          </div>
        </div>
      `}

      <!-- CHOKOLADEKAGE (Unlocked if >= 6 stars) -->
      ${isCakeUnlocked ? `
        <div class="recipe-card active-card" onclick="openIngredients('chocolate_cake')">
          <div class="recipe-img-box">
            <img src="assets/hero_chocolate_cake.jpg" alt="Chokoladekage" class="custom-card-img" decoding="async" loading="eager" width="300" height="180">
          </div>
          <div class="recipe-title">Lækker Chokoladekage</div>
          <div class="recipe-tags">
            <span class="tag">⏱️ 30 min</span>
            <span class="tag">⭐ Låst Op!</span>
          </div>
          <button class="start-recipe-btn" style="background: var(--primary-purple); box-shadow: 0 4px 0px #5E17EB;">Start Nu 🍫</button>
        </div>
      ` : `
        <div class="recipe-card locked-card" onclick="soundLocked('Chokoladekage kræver 6 stjerner! ⭐')">
          <span class="lock-badge">🔒 Låses op ved 6 ⭐</span>
          <div class="recipe-img-box">
            <img src="assets/hero_chocolate_cake.jpg" alt="Chokoladekage" class="custom-card-img" style="filter: grayscale(40%);" decoding="async" loading="lazy" width="300" height="180">
          </div>
          <div class="recipe-title">Lækker Chokoladekage</div>
          <div class="recipe-tags">
            <span class="tag">⏱️ 30 min</span>
            <span class="tag">⭐ Kræver 6 stjerner</span>
          </div>
        </div>
      `}
    </div>
  `;
}

function soundLocked(msg = '🔒 Lav Pizzaen først for at opnå stjerner og låse op!') {
  sounds.playClick();
  showToast(msg);
}

// INGREDIENTS CHECKLIST VIEW
function openIngredients(recipeId) {
  voiceover.stop();
  clearActiveTimer();
  sounds.playClick();
  state.currentRecipe = recipeId;
  state.currentView = 'ingredients';
  updateNavAriaCurrent();
  const recipe = recipeData[recipeId];

  const checkedCount = recipe.ingredients.filter(
    (ing) => state.checklist[getChecklistKey(recipeId, ing.id)]
  ).length;

  const main = document.getElementById('mainView');
  main.innerHTML = `
    <div class="checklist-container">
      <div class="step-num-badge">Trin 0 / ${recipe.steps.length} · ${recipe.title}</div>
      <h2 class="step-title">Find ingredienserne frem 🛒</h2>
      <p class="step-text">Tjek dit køkken og sæt et flueben ud for hver ting, når du har fundet den!</p>

      <div class="portion-bar">
        <div class="portion-group" role="group" aria-label="Vælg portion">
          <span class="portion-label">🍽️ Portion:</span>
          <button type="button" class="portion-pill ${state.portionMultiplier === 1 ? 'active' : ''}" onclick="setPortionMultiplier(1)">1× Normal</button>
          <button type="button" class="portion-pill ${state.portionMultiplier === 2 ? 'active' : ''}" onclick="setPortionMultiplier(2)">2× Dobbelt</button>
        </div>
        <div class="kitchen-actions-group">
          <button type="button" id="speechBtn" class="kitchen-action-btn" onclick="speakIngredients('${recipeId}')">🔊 Læs listen højt</button>
          <button type="button" class="kitchen-action-btn" onclick="copyShoppingList('${recipeId}')">📋 Kopiér indkøbsliste</button>
        </div>
      </div>

      <div class="checklist-progress-bar">
        ${checkedCount === recipe.ingredients.length
          ? `✅ Alle ${recipe.ingredients.length} ingredienser er fundet frem!`
          : `🛒 ${checkedCount} af ${recipe.ingredients.length} ingredienser fundet`}
      </div>

      <div class="checklist-grid">
        ${recipe.ingredients.map((ing) => {
          const isChecked = Boolean(state.checklist[getChecklistKey(recipeId, ing.id)]);
          const scaledName = scaleIngredientText(ing.name, state.portionMultiplier);
          return `
            <div class="check-item ${isChecked ? 'checked' : ''}" role="checkbox" aria-checked="${isChecked}" tabindex="0" onclick="toggleCheck('${ing.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleCheck('${ing.id}');}">
              <div class="check-box">${isChecked ? '✓' : ''}</div>
              <img src="${ing.img}" alt="${scaledName}" class="check-item-img" decoding="async" loading="eager" width="90" height="90">
              <span class="check-item-text">${scaledName}</span>
            </div>
          `;
        }).join('')}
      </div>

      <div class="step-nav-bar">
        <button type="button" class="big-btn prev" onclick="goHome()">⬅️ Tilbage</button>
        <button type="button" class="big-btn next" onclick="openRecipeStep('${recipeId}', 0)">Klar! Start ➡️</button>
      </div>
    </div>
  `;
  scrollMainToTop();
}

function toggleCheck(ingId) {
  const key = getChecklistKey(state.currentRecipe, ingId);
  state.checklist[key] = !state.checklist[key];
  safeSetStorage('noras_checklist_v2', JSON.stringify(state.checklist));
  if (state.checklist[key]) {
    sounds.playPop();
  } else {
    sounds.playClick();
  }
  openIngredients(state.currentRecipe);
}

function getDefaultTimerSeconds(step) {
  if (typeof step.timerSeconds === 'number' && step.timerSeconds > 0) {
    return step.timerSeconds;
  }
  return (step.timerMinutes || 10) * 60;
}

// COOKING STEP VIEW & VOICE/TIMER INTEGRATION
function openRecipeStep(recipeId = 'pizza', stepIdx = 0) {
  voiceover.stop();
  clearActiveTimer();
  sounds.playClick();
  state.currentRecipe = recipeId;
  state.currentStepIndex = stepIdx;
  state.currentView = 'cooking';
  updateNavAriaCurrent();

  const recipe = recipeData[recipeId];
  const step = recipe.steps[stepIdx];
  const defaultSecs = step.hasTimer ? getDefaultTimerSeconds(step) : 0;
  let shouldAutoResumeTimer = false;

  // Set default timer duration depending on step, restoring from localStorage if active
  if (step.hasTimer) {
    state.timerInitialSeconds = defaultSecs;
    const savedTimerEnd = safeGetStorage(`noras_timer_${recipeId}_${stepIdx}`);
    if (savedTimerEnd) {
      const remainingSecs = Math.max(0, Math.floor((parseInt(savedTimerEnd, 10) - Date.now()) / 1000));
      if (remainingSecs > 0) {
        state.timerSeconds = remainingSecs;
        shouldAutoResumeTimer = true;
      } else {
        safeRemoveStorage(`noras_timer_${recipeId}_${stepIdx}`);
        state.timerSeconds = defaultSecs;
      }
    } else {
      state.timerSeconds = defaultSecs;
    }
  }

  const stepTextForSpeech = `${step.title.replace(/[^\p{L}\p{N}\s.,!?-]/gu, '')}. ${step.text}`;
  const isShortTimer = step.hasTimer && defaultSecs < 120;
  const pctRemaining = state.timerInitialSeconds > 0
    ? Math.max(0, Math.min(100, Math.round((state.timerSeconds / state.timerInitialSeconds) * 100)))
    : 0;

  const main = document.getElementById('mainView');
  main.innerHTML = `
    <div class="checklist-container">

      <!-- STEP PROGRESS INDICATOR -->
      <div class="step-header">
        <div style="font-family: var(--font-heading); font-size: 1.05rem; color: var(--primary-pink)">
          ${recipe.title} · Trin ${step.num} af ${recipe.steps.length}
        </div>
        <div class="step-indicator" role="tablist" aria-label="Trin i opskriften">
          ${recipe.steps.map((s, idx) => `
            <button
              type="button"
              class="step-dot ${idx === stepIdx ? 'active' : (idx < stepIdx ? 'done' : '')}"
              onclick="openRecipeStep('${recipeId}', ${idx})"
              aria-label="Gå til trin ${s.num}: ${s.title}"
              aria-current="${idx === stepIdx ? 'step' : 'false'}"
              title="Trin ${s.num}: ${s.title}"
            ></button>
          `).join('')}
        </div>
      </div>

      <h2 class="step-title">${step.title}</h2>

      <!-- VOICE READ ALOUD & KITCHEN WAKE-LOCK CONTROLS -->
      <div class="step-controls-row">
        <button type="button" id="speechBtn" class="speech-btn" onclick="voiceover.toggleSpeak('${stepTextForSpeech.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}')">
          🔊 Læs Højt for Mig!
        </button>
        <button type="button" id="wakeLockBtn" class="wake-lock-btn ${state.wakeLockSentinel ? 'active' : ''}" aria-pressed="${state.wakeLockSentinel ? 'true' : 'false'}" onclick="toggleWakeLock()">
          ${state.wakeLockSentinel ? '☀️ Skærm holdes vågen' : '☀️ Hold skærm vågen'}
        </button>
      </div>

      <!-- STEP MEDIA CONTENT -->
      <div class="step-media-container">
        ${step.mediaType === 'video' ? `
          <video src="${step.mediaSrc}" class="step-video" autoplay loop muted playsinline preload="metadata"></video>
        ` : `
          <img src="${step.mediaSrc}" alt="${step.title}" class="step-img" decoding="async" loading="eager">
        `}
      </div>

      <p class="step-text" style="font-size: 1.2rem; line-height: 1.6; margin: 14px 0;">${step.text}</p>

      ${step.mathHint ? `
        <div class="math-hint-box">
          ${step.mathHint}
        </div>
      ` : ''}

      <!-- IN-APP TIMER -->
      ${step.hasTimer ? `
        <div class="timer-container">
          <div style="font-family: var(--font-heading); color: #718096;">
            ${isShortTimer ? 'Håndvask-Timer (tæl til 20!) 🧼⏱️' : 'Nedtællings-Timer ⏱️'}
          </div>
          <div id="timerDisplay" class="timer-display">${formatSeconds(state.timerSeconds)}</div>
          <div class="timer-progress-track" aria-hidden="true">
            <div id="timerProgressFill" class="timer-progress-fill" style="width: ${pctRemaining}%"></div>
          </div>
          <div id="timerAlarmBanner" class="timer-alarm-banner" hidden>
            🔔 TIDEN ER GÅET! ${isShortTimer ? 'Flot vasket, Nora! 🧼✨' : 'Din mad eller dej er klar! 🎉'}
          </div>
          <div class="timer-controls">
            <button type="button" class="timer-btn start" onclick="startTimer()">Start ⏱️</button>
            <button type="button" class="timer-btn pause" onclick="pauseTimer()">Pause ⏸️</button>
            <button type="button" class="timer-btn reset" onclick="resetTimer(${defaultSecs})">Nulstil 🔄</button>
            ${!isShortTimer ? `
              <button type="button" class="timer-btn adjust" onclick="adjustTimer(-60)">-1 min</button>
              <button type="button" class="timer-btn adjust" onclick="adjustTimer(60)">+1 min</button>
            ` : ''}
          </div>
        </div>
      ` : ''}

      <!-- BOTTOM NAVIGATION BUTTONS FOR STEP -->
      <div class="step-nav-bar">
        ${stepIdx > 0 ? `
          <button type="button" class="big-btn prev" onclick="openRecipeStep('${recipeId}', ${stepIdx - 1})">⬅️ Forrige</button>
        ` : `
          <button type="button" class="big-btn prev" onclick="openIngredients('${recipeId}')">⬅️ Tjekliste</button>
        `}

        ${step.isFinal ? `
          <button type="button" class="big-btn finish" onclick="finishRecipe('${recipeId}')">Færdig! Få 3 Stjerner ⭐⭐⭐</button>
        ` : `
          <button type="button" class="big-btn next" onclick="openRecipeStep('${recipeId}', ${stepIdx + 1})">Næste Trin ➡️</button>
        `}
      </div>

    </div>
  `;

  if (shouldAutoResumeTimer) {
    startTimer(false);
  }

  const activeVideo = main.querySelector('video');
  if (activeVideo) {
    activeVideo.play().catch(() => {});
  }

  preloadNextStepMedia(recipeId, stepIdx);
  scrollMainToTop();
}

// Backward compatibility helper
function openPizzaRecipe(stepIdx = 0) {
  openRecipeStep('pizza', stepIdx);
}

// TIMER LOGIC WITH LOCALSTORAGE PERSISTENCE
function formatSeconds(totalSecs) {
  const safe = Math.max(0, Math.floor(totalSecs));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function startTimer(setNewEndTime = true) {
  if (state.timerRunning) return;
  if (state.timerSeconds <= 0) {
    state.timerSeconds = state.timerInitialSeconds || 20;
  }
  sounds.playClick();
  state.timerRunning = true;
  state.timerFinished = false;

  const alarmBanner = document.getElementById('timerAlarmBanner');
  if (alarmBanner) alarmBanner.hidden = true;

  if (setNewEndTime) {
    const timerEndTime = Date.now() + (state.timerSeconds * 1000);
    safeSetStorage(`noras_timer_${state.currentRecipe}_${state.currentStepIndex}`, timerEndTime);
  }

  state.timerInterval = setInterval(() => {
    const savedTimerEnd = safeGetStorage(`noras_timer_${state.currentRecipe}_${state.currentStepIndex}`);
    if (savedTimerEnd) {
      state.timerSeconds = Math.max(0, Math.floor((parseInt(savedTimerEnd, 10) - Date.now()) / 1000));
    } else {
      state.timerSeconds = Math.max(0, state.timerSeconds - 1);
    }

    updateTimerDisplay();

    if (state.timerSeconds <= 0) {
      clearActiveTimer();
      state.timerFinished = true;
      safeRemoveStorage(`noras_timer_${state.currentRecipe}_${state.currentStepIndex}`);
      sounds.playFanfare();
      const banner = document.getElementById('timerAlarmBanner');
      if (banner) banner.hidden = false;
      showToast('🔔 Tiden er gået! Godt gået, Nora! 🎉', 5000);
    }
  }, 1000);
}

function pauseTimer() {
  sounds.playClick();
  clearActiveTimer();
  safeRemoveStorage(`noras_timer_${state.currentRecipe}_${state.currentStepIndex}`);
}

function resetTimer(totalSecs) {
  pauseTimer();
  const safeSecs = totalSecs > 0 ? totalSecs : 600;
  state.timerSeconds = safeSecs;
  state.timerInitialSeconds = safeSecs;
  const alarmBanner = document.getElementById('timerAlarmBanner');
  if (alarmBanner) alarmBanner.hidden = true;
  updateTimerDisplay();
}

function adjustTimer(deltaSecs) {
  sounds.playClick();
  state.timerSeconds = Math.max(60, state.timerSeconds + deltaSecs);
  if (state.timerSeconds > state.timerInitialSeconds) {
    state.timerInitialSeconds = state.timerSeconds;
  }
  if (state.timerRunning) {
    const timerEndTime = Date.now() + (state.timerSeconds * 1000);
    safeSetStorage(`noras_timer_${state.currentRecipe}_${state.currentStepIndex}`, timerEndTime);
  }
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const display = document.getElementById('timerDisplay');
  if (display) {
    display.innerText = formatSeconds(state.timerSeconds);
  }
  const fill = document.getElementById('timerProgressFill');
  if (fill && state.timerInitialSeconds > 0) {
    const pct = Math.max(0, Math.min(100, Math.round((state.timerSeconds / state.timerInitialSeconds) * 100)));
    fill.style.width = `${pct}%`;
  }
}

// RECIPE QUIZZES DATA
const recipeQuizzes = {
  pizza: {
    question: 'Hvor lang tid skulle pizzadejen hæve i skålen? ⏱️',
    options: [
      { text: 'A) 5 minutter', correct: false },
      { text: 'B) 30 minutter', correct: true },
      { text: 'C) 2 timer', correct: false }
    ]
  },
  pancakes: {
    question: 'Hvorfor skulle pandekagedejen hvile i 10 minutter? 🥞',
    options: [
      { text: 'A) Så melet opsuger mælken og bliver blødt', correct: true },
      { text: 'B) Så dejen fryser til is', correct: false },
      { text: 'C) Så dejen bliver grøn', correct: false }
    ]
  },
  chocolate_cake: {
    question: 'Hvilken temperatur skal ovnen tændes på til chokoladekagen? 🍫🔥',
    options: [
      { text: 'A) 100°C', correct: false },
      { text: 'B) 180°C varmluft', correct: true },
      { text: 'C) 500°C', correct: false }
    ]
  }
};

// FINISH RECIPE CELEBRATION WITH QUIZ
function finishRecipe(recipeId = 'pizza') {
  voiceover.stop();
  clearActiveTimer();
  sounds.playFanfare();
  addStars(3);
  state.quizAnswered = false;
  state.completedRecipes[recipeId] = true;
  safeSetStorage('noras_completed_recipes_v2', JSON.stringify(state.completedRecipes));

  if (window.confetti) {
    confetti({
      particleCount: 140,
      spread: 90,
      origin: { y: 0.6 }
    });
  }

  const recipe = recipeData[recipeId];
  const quiz = recipeQuizzes[recipeId];

  let trophyImg = 'assets/pizza_trophy.jpg';
  let title = 'PIZZA-MESTER!';

  if (recipeId === 'pancakes') {
    trophyImg = 'assets/pancake_trophy.jpg';
    title = 'PANDEKAGE-MESTER!';
  } else if (recipeId === 'chocolate_cake') {
    trophyImg = 'assets/hero_chocolate_cake.jpg';
    title = 'KAGE-MESTER!';
  }

  const main = document.getElementById('mainView');
  main.innerHTML = `
    <div style="text-align: center; padding: 32px 20px; background: white; border-radius: 24px; border: 4px solid var(--primary-yellow);">
      <img src="${trophyImg}" alt="Trofæ" style="width:140px; height:140px; object-fit:cover; border-radius:24px; box-shadow:0 8px 24px rgba(0,0,0,0.15); animation: floatPizza 2s infinite ease-in-out;">
      <h1 style="font-family: var(--font-heading); font-size: 2.3rem; color: var(--primary-pink); margin: 12px 0;">
        SEJT GÅET, NORA! 🎉
      </h1>
      <p style="font-size: 1.3rem; font-weight: bold; color: var(--text-dark); margin-bottom: 20px;">
        Du er nu en ægte ${title} Du har optjent 3 nye stjerner! ⭐⭐⭐
      </p>

      <!-- INTERACTIVE QUIZ FOR EXTRA BONUS STAR -->
      <div id="quizBox" class="quiz-card">
        <div class="quiz-title">⭐ Ekstra Bonus-Stjerne Spørgsmål ⭐</div>
        <div class="quiz-question">${quiz.question}</div>
        <div class="quiz-options">
          ${quiz.options.map((opt, idx) => `
            <button class="quiz-opt-btn" onclick="answerQuiz(${idx}, ${opt.correct})">
              ${opt.text}
            </button>
          `).join('')}
        </div>
      </div>

      <div style="display: flex; gap: 16px; justify-content: center; margin-top: 24px;">
        <button class="big-btn next" onclick="goHome()">Gå til Forsiden 🏠</button>
        <button class="big-btn finish" onclick="openBadges()">Se Mine Trofæer 🏆</button>
      </div>
    </div>
  `;
}

function answerQuiz(optIdx, isCorrect) {
  if (state.quizAnswered) return;
  const btns = document.querySelectorAll('.quiz-opt-btn');
  if (!btns[optIdx]) return;
  if (isCorrect) {
    state.quizAnswered = true;
    sounds.playChime();
    addStars(1);
    btns[optIdx].classList.add('correct-opt');
    btns[optIdx].innerHTML += ' 🎉 RIGTIGT! (+1 BONUS ⭐)';
    btns.forEach((btn) => { btn.disabled = true; });
    if (window.confetti) {
      confetti({ particleCount: 80, spread: 60, origin: { y: 0.7 } });
    }
  } else {
    sounds.playClick();
    btns[optIdx].classList.add('wrong-opt');
    if (!btns[optIdx].innerHTML.includes('Prøv igen')) {
      btns[optIdx].innerHTML += ' ❌ Prøv igen!';
    }
  }
}

// PRINTABLE DIPLOMA GENERATOR
function printDiploma() {
  sounds.playFanfare();
  const dateStr = new Date().toLocaleDateString('da-DK', { year: 'numeric', month: 'long', day: 'numeric' });
  const printArea = document.getElementById('diplomaPrintArea');
  
  printArea.innerHTML = `
    <div class="diploma-border">
      <div>
        <div style="font-size: 3rem;">🏆 ⭐ 🍕 🥞 🍫 ⭐ 🏆</div>
        <h1 class="diploma-header-title">NORAS KOKKESKOLE</h1>
        <div class="diploma-sub-title">OFFICIELT STJERNEKOK-DIPLOM</div>
      </div>

      <div>
        <p style="font-size: 1.4rem; color: #4A5568; margin-top: 10px;">Dette æres-diplom tildeles hermed:</p>
        <div class="diploma-name">NORA</div>
        <p class="diploma-body-text">
          for at have gennemført kokkeskolens opskrifter fra bunden, æltet dej, bagt i ovnen og optjent <strong style="color:#D69E2E;">${state.stars} Guld-Stjerner!</strong>
        </p>
      </div>

      <div class="diploma-badges-row">
        <div class="diploma-badge-item">
          <img src="assets/pizza_trophy.jpg" class="diploma-badge-img"><br>
          Pizza-Mester 🍕
        </div>
        <div class="diploma-badge-item">
          <img src="assets/pancake_trophy.jpg" class="diploma-badge-img"><br>
          Pandekage-Konge 🥞
        </div>
        <div class="diploma-badge-item">
          <img src="assets/hero_chocolate_cake.jpg" class="diploma-badge-img"><br>
          Kage-Mester 🍫
        </div>
      </div>

      <div class="diploma-footer-signatures">
        <div>📅 Dato: ${dateStr}</div>
        <div>✍️ Chef Nora & Voksne Hjælper</div>
      </div>
    </div>
  `;
  
  window.print();
}

// BADGES & DIPLOMA VIEW
function openBadges() {
  voiceover.stop();
  clearActiveTimer();
  sounds.playClick();
  state.currentView = 'badges';
  updateNavAriaCurrent();
  const isPizzaCompleted = Boolean(state.completedRecipes.pizza) || state.stars >= 3;
  const isPancakesCompleted = Boolean(state.completedRecipes.pancakes) || state.stars >= 6;
  const isCakeCompleted = Boolean(state.completedRecipes.chocolate_cake) || state.stars >= 9;

  const main = document.getElementById('mainView');
  main.innerHTML = `
    <div class="checklist-container">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px; margin-bottom:16px;">
        <div>
          <h2 class="step-title" style="margin-bottom:4px;">Noras Trofæer & Diplomer 🏆</h2>
          <p class="step-text" style="margin-bottom:0;">Her er alle de seje kokke-mærker du har låst op for!</p>
        </div>
        <button class="big-btn finish" onclick="printDiploma()" style="flex:none; padding:12px 24px; font-size:1.2rem; background: linear-gradient(135deg, #FFD166 0%, #F77F00 100%); color:white; box-shadow:0 4px 0px #C66900;">
          🖨️ Print Mit Kokkediplom! 📜
        </button>
      </div>

      <div class="badges-grid">
        <div class="badge-card" style="${isPizzaCompleted ? '' : 'opacity: 0.65;'}">
          <img src="assets/pizza_trophy.jpg" alt="Pizza Trofæ" class="custom-trophy-img" style="${isPizzaCompleted ? '' : 'filter: grayscale(50%);'}">
          <div class="badge-title">Dej-Mester & Pizza-Mester</div>
          ${isPizzaCompleted ? `<span class="tag" style="background:#E6FFFA; color:#049A73;">Opnået! ⭐</span>` : `<span class="tag">Lav Pizza</span>`}
        </div>

        <div class="badge-card">
          <img src="assets/chef_mascot.jpg" alt="Kokke Mærke" class="custom-trophy-img">
          <div class="badge-title">Ren Vaskebjørn</div>
          <span class="tag" style="background:#E6FFFA; color:#049A73;">Opnået! 🧼</span>
        </div>

        <div class="badge-card" style="${isPancakesCompleted ? '' : 'opacity: 0.65;'}">
          <img src="assets/pancake_trophy.jpg" alt="Pandekage Trofæ" class="custom-trophy-img" style="${isPancakesCompleted ? '' : 'filter: grayscale(50%);'}">
          <div class="badge-title">Pandekage-Konge 🥞</div>
          ${isPancakesCompleted ? `<span class="tag" style="background:#E6FFFA; color:#049A73;">Opnået! ⭐</span>` : `<span class="tag">Lav Pandekager</span>`}
        </div>

        <div class="badge-card" style="${isCakeCompleted ? '' : 'opacity: 0.65;'}">
          <img src="assets/hero_chocolate_cake.jpg" alt="Chokoladekage Trofæ" class="custom-trophy-img" style="${isCakeCompleted ? '' : 'filter: grayscale(50%);'}">
          <div class="badge-title">Kage-Mester 🍫</div>
          ${isCakeCompleted ? `<span class="tag" style="background:#E6FFFA; color:#049A73;">Opnået! ⭐</span>` : `<span class="tag">Bage Chokoladekage</span>`}
        </div>
      </div>

      <div style="margin-top: 24px;">
        <button class="big-btn prev" onclick="goHome()">⬅️ Tilbage</button>
      </div>
    </div>
  `;
}
