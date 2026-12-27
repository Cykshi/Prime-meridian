// Ancient Trade Routes (4000 BCE -> 500 CE)
// Waypoints are [lng, lat] coordinates rendered as glowing elevated geodesic arcs.

export const ANCIENT_TRADE_ROUTES = [
  {
    id: "uruk-anatolia-obsidian",
    name: "Uruk–Anatolia Obsidian & Timber Route",
    startYear: -4000,
    endYear: -2500,
    activeLabel: "~4000 – 2500 BCE",
    endpoints: "URUK ↔ EUPHRATES ↔ ANATOLIAN HIGHLANDS",
    goods: "Volcanic obsidian blades, Anatolian copper, cedar timber & Sumerian wool",
    linkedCivIds: ["sumer", "elam"],
    color: "#f97316",
    summary:
      "The earliest long-distance river-and-donkey trade network of the Uruk Expansion, carrying volcanic obsidian and mountain timber down the Euphrates to resource-poor southern Mesopotamia.",
    waypoints: [
      [45.64, 31.32], // Uruk
      [44.42, 32.54], // Central Mesopotamia
      [40.88, 34.55], // Mari / Middle Euphrates
      [38.0, 36.8], // Habuba Kabira / Carchemish
      [34.8, 38.6], // Cappadocia obsidian
    ],
  },
  {
    id: "badakhshan-lapis-tin",
    name: "Badakhshan Lapis Lazuli & Tin Route",
    startYear: -3800,
    endYear: -1500,
    activeLabel: "~3800 – 1500 BCE",
    endpoints: "BADAKHSHAN (AFGHANISTAN) ↔ BMAC ↔ ELAM & UR ↔ EGYPT",
    goods: "Deep-blue lapis lazuli, Central Asian tin ore, turquoise & steatite",
    linkedCivIds: ["sumer", "indus-valley", "bmac-oxus", "ancient-egypt-old", "akkad-babylon"],
    color: "#38bdf8",
    summary:
      "Overland pack trains hauled Afghanistan's prized blue lapis lazuli and bronze-making tin over 4,000 km to decorate royal tombs at Ur and Tutankhamun's funerary mask in Egypt.",
    waypoints: [
      [70.78, 36.21], // Sar-i-Sang (Badakhshan)
      [62.19, 37.66], // Gonur Tepe (BMAC)
      [51.4, 35.7], // Iranian Plateau
      [48.25, 32.19], // Susa (Elam)
      [46.1, 30.96], // Ur
      [35.2, 33.27], // Levant coast
      [31.25, 29.85], // Memphis
    ],
  },
  {
    id: "indus-mesopotamia-sea",
    name: "Indus–Mesopotamia Sea Route",
    startYear: -2600,
    endYear: -1700,
    activeLabel: "~2600 – 1700 BCE",
    endpoints: "LOTHAL & MOHENJO-DARO ↔ DILMUN ↔ UR",
    goods: "Carnelian beads, lapis lazuli, timber, ivory, copper, textiles & barley",
    linkedCivIds: ["indus-valley", "sumer", "akkad-babylon"],
    color: "#f59e0b",
    summary:
      "Bronze Age merchant ships sailed the Arabian Sea and Persian Gulf, connecting Indus Valley ports ('Meluhha') through Dilmun (Bahrain) to Sumerian river cities.",
    waypoints: [
      [72.25, 22.52], // Lothal
      [67.0, 24.85], // Indus Delta
      [61.5, 25.0], // Makran Coast
      [56.4, 26.2], // Strait of Hormuz
      [50.55, 26.22], // Dilmun (Bahrain)
      [48.2, 29.8], // Gulf head
      [46.1, 30.96], // Ur
    ],
  },
  {
    id: "nile-punt-route",
    name: "Nile & Red Sea Punt Route",
    startYear: -2500,
    endYear: -1050,
    activeLabel: "~2500 – 1050 BCE",
    endpoints: "MEMPHIS ↔ THEBES ↔ KERMA ↔ LAND OF PUNT",
    goods: "Gold, frankincense, myrrh, ebony, ivory, leopard skins & turquoise",
    linkedCivIds: ["ancient-egypt-old", "ancient-egypt-new", "kush"],
    color: "#fbbf24",
    summary:
      "Pharaonic river fleets and Red Sea expeditions connected Lower Egypt with Nubian gold mines in Kush and the aromatic incense ports of the Horn of Africa.",
    waypoints: [
      [31.25, 29.85], // Memphis
      [32.64, 25.69], // Thebes
      [34.2, 26.1], // Red Sea crossing (Wadi Hammamat)
      [37.2, 19.6], // Red Sea coast
      [40.0, 15.3], // Eritrean coast / Punt
      [43.1, 11.6], // Horn of Africa
    ],
  },
  {
    id: "aegean-levant-bronze",
    name: "Aegean–Levant Bronze Network",
    startYear: -2000,
    endYear: -1177,
    activeLabel: "~2000 – 1177 BCE",
    endpoints: "MYCENAE & KNOSSOS ↔ CYPRUS ↔ UGARIT ↔ MEMPHIS",
    goods: "Cypriot copper ingots, tin, olive oil, wine, blue glass & cedar timber",
    linkedCivIds: ["minoan", "mycenaean", "hittite", "ancient-egypt-new", "phoenicia"],
    color: "#38bdf8",
    summary:
      "The lifeblood of the Late Bronze Age: circular Mediterranean voyages like the Uluburun shipwreck carried raw copper and tin needed to forge bronze across four empires.",
    waypoints: [
      [22.75, 37.73], // Mycenae
      [25.16, 35.3], // Knossos
      [29.6, 36.1], // Lycian coast (Uluburun)
      [33.3, 34.9], // Cyprus (Alashiya)
      [35.78, 35.6], // Ugarit
      [35.2, 33.27], // Tyre
      [31.25, 29.85], // Memphis
    ],
  },
  {
    id: "phoenician-mediterranean",
    name: "Mediterranean Sea Lanes",
    startYear: -1200,
    endYear: -146,
    activeLabel: "~1200 – 146 BCE",
    endpoints: "TYRE ↔ ATHENS ↔ CARTHAGE ↔ GADES (CADIZ)",
    goods: "Tyrian purple dye, silver, cedar, wine, olive oil, glass & alphabet scripts",
    linkedCivIds: ["phoenicia", "carthage", "classical-greece", "roman-republic-empire"],
    color: "#22d3ee",
    summary:
      "Phoenician, Greek, and Carthaginian mariners wove the entire Mediterranean into a single maritime economy, spreading coinage, colonies, and alphabetic writing.",
    waypoints: [
      [35.2, 33.27], // Tyre
      [28.2, 36.4], // Rhodes
      [23.72, 37.98], // Athens
      [15.28, 37.07], // Syracuse
      [10.32, 36.85], // Carthage
      [2.17, 41.38], // Iberian coast
      [-6.29, 36.53], // Gades
    ],
  },
  {
    id: "persian-royal-road",
    name: "Persian Royal Road",
    startYear: -520,
    endYear: -330,
    activeLabel: "~520 – 330 BCE",
    endpoints: "PERSEPOLIS & SUSA ↔ BABYLON ↔ SARDIS",
    goods: "Imperial dispatches, gold darics, textiles, spices, horses & diplomatic envoys",
    linkedCivIds: ["achaemenid-persia", "classical-greece"],
    color: "#fb923c",
    summary:
      "Built by Darius the Great with 111 relay stations over 2,700 km, enabling mounted couriers to cross the Achaemenid Empire from the Aegean to Iran in just seven days.",
    waypoints: [
      [52.89, 29.93], // Persepolis
      [48.25, 32.19], // Susa
      [44.42, 32.54], // Babylon
      [43.15, 36.36], // Arbela / Nineveh
      [38.3, 38.3], // Anatolian plateau
      [32.8, 39.6], // Gordium
      [28.04, 38.49], // Sardis
    ],
  },
  {
    id: "incense-route",
    name: "Arabian Incense Route",
    startYear: -1000,
    endYear: 400,
    activeLabel: "~1000 BCE – 400 CE",
    endpoints: "MARIB & DHOFAR ↔ PETRA ↔ GAZA & ALEXANDRIA",
    goods: "Frankincense, myrrh, Indian spices, pearls, aromatics & Arabian horses",
    linkedCivIds: ["ancient-egypt-new", "assyria", "achaemenid-persia", "roman-republic-empire", "axum"],
    color: "#facc15",
    summary:
      "Camel caravans crossed 2,000 km of desert oases from southern Arabia and the Horn of Africa to Petra and Mediterranean ports, supplying temples across the ancient world.",
    waypoints: [
      [54.1, 17.02], // Dhofar
      [45.32, 15.42], // Marib
      [41.5, 19.5], // Hijaz oasis corridor
      [37.9, 26.6], // Hegra
      [35.44, 30.33], // Petra
      [34.46, 31.5], // Gaza
      [29.92, 31.2], // Alexandria
    ],
  },
  {
    id: "amber-road",
    name: "The Amber Road",
    startYear: -1500,
    endYear: 450,
    activeLabel: "~1500 BCE – 450 CE",
    endpoints: "BALTIC COAST ↔ DANUBE ↔ AQUILEIA & ROME",
    goods: "Baltic amber, furs, iron, Roman glassware, wine & bronze vessels",
    linkedCivIds: ["mycenaean", "classical-greece", "roman-republic-empire"],
    color: "#f59e0b",
    summary:
      "An overland corridor carrying fossilized golden resin from the Baltic Sea southward through Central Europe to Mediterranean workshops and Roman patrician villas.",
    waypoints: [
      [18.65, 54.35], // Baltic Coast (Gdansk)
      [17.03, 51.1], // Oder crossing
      [16.37, 48.2], // Carnuntum (Danube)
      [14.5, 46.05], // Emona
      [13.37, 45.77], // Aquileia
      [12.49, 41.9], // Rome
    ],
  },
  {
    id: "silk-road",
    name: "The Silk Road",
    startYear: -130,
    endYear: 1500,
    activeLabel: "~130 BCE – 1500 CE",
    endpoints: "CHANG'AN & BEIJING ↔ SAMARKAND ↔ BAGHDAD ↔ CONSTANTINOPLE & VENICE",
    goods: "Chinese silk, porcelain, paper, gunpowder, spices, horses & astronomy texts",
    linkedCivIds: [
      "han-china",
      "kushan-india",
      "parthia",
      "sasanian-persia",
      "roman-republic-empire",
      "tang-china",
      "abbasid",
      "byzantine",
      "song-china",
      "mongol",
      "ming-china",
      "ottoman",
      "renaissance-italy",
    ],
    color: "#fbbf24",
    summary:
      "Spanning over 6,400 km across Eurasia from Han Chang'an through Tang, Abbasid, and Mongol Pax Mongolica eras to Constantinople and Venice—carrying silk, paper, compasses, and scholarship.",
    waypoints: [
      [116.4, 39.9], // Beijing (Dadu / Ming)
      [108.94, 34.26], // Chang'an
      [94.66, 40.14], // Dunhuang
      [75.99, 39.47], // Kashgar
      [66.96, 39.65], // Samarkand
      [62.19, 37.66], // Merv
      [44.36, 33.31], // Baghdad / Ctesiphon
      [28.98, 41.01], // Constantinople
      [12.32, 45.44], // Venice
    ],
  },
  {
    id: "indian-ocean-monsoon",
    name: "Indian Ocean Monsoon Network",
    startYear: -100,
    endYear: 1500,
    activeLabel: "~100 BCE – 1500 CE",
    endpoints: "RED SEA & ADEN ↔ MALABAR & SRI LANKA ↔ MALACCA & QUANZHOU",
    goods: "Black pepper, porcelain, cotton textiles, African ivory, cloves & frankincense",
    linkedCivIds: [
      "roman-republic-empire",
      "axum",
      "kushan-india",
      "gupta-india",
      "sasanian-persia",
      "abbasid",
      "chola",
      "khmer",
      "song-china",
      "ming-china",
    ],
    color: "#38bdf8",
    summary:
      "Timed to seasonal monsoon winds, Greco-Roman, Aksumite, Arab, Chola, and Chinese fleets sailed smooth open-ocean arcs across the Arabian Sea, Bay of Bengal, and Strait of Malacca.",
    waypoints: [
      [36.2, 21.5], // Red Sea corridor
      [44.5, 12.6], // Aden / Bab-el-Mandeb
      [58.5, 18.0], // Arabian Sea monsoon arc
      [72.2, 17.5], // Western India (Konkan / Barygaza)
      [76.0, 9.8], // Malabar (Muziris)
      [80.4, 6.0], // Southern Sri Lanka
      [91.5, 8.8], // Bay of Bengal / Andaman Sea
      [102.2, 2.2], // Strait of Malacca
      [112.5, 13.0], // South China Sea
      [118.67, 24.87], // Quanzhou
    ],
  },
  {
    id: "mesoamerican-jade-obsidian",
    name: "Mesoamerican Obsidian & Jade Network",
    startYear: -1200,
    endYear: 1500,
    activeLabel: "~1200 BCE – 1500 CE",
    endpoints: "TENOCHTITLAN & TEOTIHUACAN ↔ LA VENTA ↔ TIKAL",
    goods: "Green Pachuca obsidian, Motagua jade, cacao beans, quetzal feathers & gold",
    linkedCivIds: ["olmec", "maya", "teotihuacan", "aztec"],
    color: "#a78bfa",
    summary:
      "Foot-borne pochteca merchant caravans linked central Mexican obsidian quarries with Gulf Coast lowlands and Maya jungle cities from Olmec times through the Aztec Empire.",
    waypoints: [
      [-99.13, 19.43], // Tenochtitlan / Teotihuacan
      [-94.04, 18.1], // La Venta
      [-92.2, 16.7], // Chiapas highlands
      [-90.55, 14.63], // Kaminaljuyu
      [-89.62, 17.22], // Tikal
    ],
  },
  {
    id: "trans-saharan-gold-salt",
    name: "Trans-Saharan Gold–Salt Route",
    startYear: 700,
    endYear: 1500,
    activeLabel: "~700 – 1500 CE",
    endpoints: "TIMBUKTU & GAO ↔ TAGHAZA ↔ SIJILMASA ↔ CAIRO",
    goods: "West African gold dust, Saharan rock salt, Arabic manuscripts, ivory & textiles",
    linkedCivIds: ["mali", "abbasid", "renaissance-italy"],
    color: "#f59e0b",
    summary:
      "Camel caravans of up to 12,000 animals crossed the Sahara linking the goldfields of Mali and the libraries of Timbuktu to North African ports, Cairo, and Mediterranean mints.",
    waypoints: [
      [-3.01, 16.77], // Timbuktu
      [-4.98, 23.62], // Taghaza salt mines
      [-4.27, 31.28], // Sijilmasa
      [10.18, 36.8], // Tunis
      [31.23, 30.04], // Cairo
    ],
  },
  {
    id: "hanseatic-baltic-routes",
    name: "Hanseatic & North Sea–Baltic Routes",
    startYear: 800,
    endYear: 1500,
    activeLabel: "~800 – 1500 CE",
    endpoints: "NOVGOROD ↔ VISBY ↔ LÜBECK ↔ BRUGES & LONDON",
    goods: "Baltic timber, furs, amber, salted herring, wool cloth, silver & salt",
    linkedCivIds: ["viking", "medieval-europe", "renaissance-italy"],
    color: "#38bdf8",
    summary:
      "Pioneered by Norse longships and formalized by the Hanseatic League of guild cities, northern maritime cogs connected Russian fur markets across the Baltic and North Seas to Flanders and England.",
    waypoints: [
      [31.27, 58.52], // Novgorod
      [18.29, 57.64], // Visby (Gotland)
      [10.69, 53.87], // Lübeck
      [9.99, 53.55], // Hamburg
      [3.22, 51.21], // Bruges
      [-0.12, 51.51], // London
    ],
  },
  {
    id: "inca-qhapaq-nan",
    name: "Inca Qhapaq Ñan (Royal Road)",
    startYear: 1400,
    endYear: 1500,
    activeLabel: "~1400 – 1533 CE",
    endpoints: "QUITO ↔ CUSCO ↔ LAKE TITICACA ↔ SANTIAGO",
    goods: "Alpaca wool, freeze-dried potatoes, maize, gold, coca leaves & quipu dispatches",
    linkedCivIds: ["inca"],
    color: "#fb7185",
    summary:
      "Over 30,000 km of stone-paved Andean highways, suspension bridges, and chasqui relay stations unified the Inca Empire across 5,000-meter mountain passes without wheeled vehicles.",
    waypoints: [
      [-78.47, -0.18], // Quito
      [-78.51, -7.16], // Cajamarca
      [-71.98, -13.53], // Cusco
      [-69.0, -16.1], // Lake Titicaca
      [-68.0, -22.5], // Atacama / Altiplano
      [-70.66, -33.45], // Santiago
    ],
  },
  {
    id: "grand-trunk-road",
    name: "Grand Trunk Road (Uttarapatha)",
    startYear: -320,
    endYear: 1500,
    activeLabel: "~320 BCE – 1500+ CE",
    endpoints: "TAXILA ↔ DELHI ↔ PATALIPUTRA ↔ BENGAL PORTS",
    goods: "Cotton muslins, indigo, spices, horses, Buddhist texts & imperial edicts",
    linkedCivIds: ["maurya-india", "kushan-india", "gupta-india", "delhi-sultanate"],
    color: "#f59e0b",
    summary:
      "Engineered by the Maurya Empire with shade trees, milestones, and rest houses, the 2,500 km highway connected the Silk Road passes of Taxila across the Ganges plain to the Bay of Bengal.",
    waypoints: [
      [72.8, 33.75], // Taxila
      [74.34, 31.55], // Lahore
      [77.22, 28.65], // Delhi / Indraprastha
      [83.0, 25.3], // Varanasi
      [85.14, 25.61], // Pataliputra
      [88.1, 22.3], // Tamralipta
    ],
  },
  {
    id: "varangian-river-route",
    name: "Varangian River Route (Baltic → Byzantium)",
    startYear: 780,
    endYear: 1240,
    activeLabel: "~780 – 1240 CE",
    endpoints: "BIRKA (SWEDEN) ↔ NOVGOROD ↔ KYIV ↔ CONSTANTINOPLE",
    goods: "Northern furs, honey, wax, amber, Byzantine silk, silver dirhams & wine",
    linkedCivIds: ["viking", "kievan-rus", "byzantine"],
    color: "#60a5fa",
    summary:
      "Norse and Slavic river fleets portaged shallow-draft longships between the Baltic, Volkhov, and Dnieper rivers—forging Kievan Rus' and linking Scandinavia straight to Constantinople.",
    waypoints: [
      [17.55, 59.33], // Birka
      [31.27, 58.52], // Novgorod
      [32.04, 54.78], // Smolensk
      [30.52, 50.45], // Kyiv
      [31.0, 46.5], // Black Sea mouth
      [28.98, 41.01], // Constantinople
    ],
  },
  {
    id: "zheng-he-voyages",
    name: "Zheng He Treasure Fleet Voyages",
    startYear: 1405,
    endYear: 1440,
    activeLabel: "1405 – 1433 CE",
    endpoints: "NANJING ↔ MALACCA ↔ CALICUT ↔ HORMUZ ↔ MOMBASA",
    goods: "Ming porcelain, silk, exotic giraffes, spices, frankincense & diplomatic tribute",
    linkedCivIds: ["ming-china", "vijayanagara", "swahili-coast"],
    color: "#f43f5e",
    summary:
      "Admiral Zheng He led seven colossal Ming expeditions of up to 300 ships across the South China Sea and Indian Ocean—reaching Arabia and East Africa decades before European caravels.",
    waypoints: [
      [118.8, 32.06], // Nanjing
      [118.67, 24.87], // Quanzhou
      [111.5, 11.5], // South China Sea
      [102.25, 2.2], // Malacca
      [90.0, 7.5], // Bay of Bengal
      [80.2, 6.0], // Sri Lanka
      [75.78, 11.25], // Calicut
      [60.5, 16.5], // Arabian Sea
      [48.0, 12.5], // Gulf of Aden
      [40.2, -3.5], // Mombasa / Swahili Coast
    ],
  },
  {
    id: "nile-river-corridor",
    name: "Nile–Byblos River & Cedar Corridor",
    startYear: -4000,
    endYear: -1200,
    activeLabel: "~4000 – 1200 BCE",
    endpoints: "ASWAN ↔ THEBES ↔ MEMPHIS ↔ BYBLOS (LEBANON)",
    goods: "Lebanese cedar beams, Aswan granite, Nubian gold, linen, papyrus & grain",
    linkedCivIds: ["predynastic-egypt", "ancient-egypt-old", "ancient-egypt-new", "phoenicia", "kerma"],
    color: "#facc15",
    summary:
      "Prevailing north winds pushed Egyptian sailboats south up the Nile while the river current carried heavy stone barges north—connecting directly to coastal ships fetching cedar from Byblos.",
    waypoints: [
      [32.89, 24.09], // Aswan
      [32.64, 25.69], // Thebes
      [31.25, 29.85], // Memphis
      [31.9, 31.4], // Nile Delta mouth
      [35.65, 34.12], // Byblos
    ],
  },
  {
    id: "indus-balochistan-tracks",
    name: "Indus–Balochistan Overland Tracks",
    startYear: -4000,
    endYear: -2000,
    activeLabel: "~4000 – 2000 BCE",
    endpoints: "HARAPPA ↔ MEHRGARH ↔ BOLAN PASS ↔ SHAHR-E SOKHTA",
    goods: "Turquoise, lapis lazuli, copper ore, marine shells, cotton & painted pottery",
    linkedCivIds: ["mehrgarh", "indus-valley", "bmac-oxus"],
    color: "#14b8a6",
    summary:
      "Pack-oxen trails threading the Bolan and Khyber passes linked Mehrgarh and Early Harappan river towns to Iranian Plateau and Central Asian mineral quarries.",
    waypoints: [
      [72.86, 30.63], // Harappa
      [68.14, 27.32], // Mohenjo-daro
      [67.62, 29.38], // Mehrgarh
      [66.98, 30.18], // Quetta / Bolan Pass
      [61.33, 30.59], // Shahr-e Sokhta
    ],
  },
  {
    id: "kanesh-assur-caravans",
    name: "Assur–Kanesh Donkey Caravan Route",
    startYear: -2000,
    endYear: -1700,
    activeLabel: "~2000 – 1700 BCE",
    endpoints: "ASSUR (TIGRIS) ↔ UPPER MESOPOTAMIA ↔ KANESH (ANATOLIA)",
    goods: "Central Asian tin, fine Babylonian wool textiles, Anatolian silver & gold",
    linkedCivIds: ["assyria", "hittite", "akkad-babylon"],
    color: "#fb923c",
    summary:
      "Documented by 23,000 clay merchant letters at Kültepe (Kanesh), Old Assyrian donkey caravans crossed 1,000 km of Taurus Mountain passes in six weeks to trade tin and cloth for Anatolian silver.",
    waypoints: [
      [43.26, 35.45], // Assur
      [40.6, 37.1], // Harran / Upper Euphrates
      [38.3, 38.3], // Malatya pass
      [35.63, 38.85], // Kanesh (Kültepe)
    ],
  },
  {
    id: "steppe-chariot-network",
    name: "Eurasian Steppe Chariot & Bronze Network",
    startYear: -2000,
    endYear: -1000,
    activeLabel: "~2000 – 1000 BCE",
    endpoints: "SINTASHTA (URALS) ↔ ALTAI MOUNTAINS ↔ ANYANG (SHANG)",
    goods: "Spoked war chariots, horses, tin-bronze weapons, jade & steppe wool",
    linkedCivIds: ["bmac-oxus", "shang-china", "scythians"],
    color: "#a78bfa",
    summary:
      "Long before the Silk Road, pastoralist highways across the Eurasian steppe transmitted the spoke-wheeled horse chariot, wheat, and bronze metallurgy from the Urals to Shang Dynasty China.",
    waypoints: [
      [60.17, 52.49], // Sintashta
      [71.4, 51.1], // Kazakh Steppe
      [86.0, 48.0], // Altai Corridor
      [100.5, 39.0], // Hexi Corridor
      [114.3, 36.12], // Anyang (Shang)
    ],
  },
  {
    id: "garamantian-sahara-tracks",
    name: "Garamantian Trans-Saharan Tracks",
    startYear: -1000,
    endYear: 650,
    activeLabel: "~1000 BCE – 650 CE",
    endpoints: "LEPTIS MAGNA ↔ GARAMA (FEZZAN) ↔ LAKE CHAD",
    goods: "Saharan carbuncle gems, salt, ivory, ostrich feathers, Roman glass & wine",
    linkedCivIds: ["garamantes", "carthage", "roman-republic-empire", "nok-culture"],
    color: "#eab308",
    summary:
      "The earliest trans-Saharan corridor, navigated first by horse chariots and later camels from Mediterranean Carthage and Leptis Magna through the oasis capital of Garama toward Lake Chad.",
    waypoints: [
      [14.29, 32.64], // Leptis Magna
      [13.1, 26.5], // Garama (Fezzan)
      [13.5, 19.5], // Kawar salt oases
      [14.0, 13.2], // Lake Chad basin
    ],
  },
  {
    id: "celtic-salt-tin-routes",
    name: "Celtic Salt & Atlantic Tin Routes",
    startYear: -1000,
    endYear: -50,
    activeLabel: "~1000 – 50 BCE",
    endpoints: "CORNWALL (BRITAIN) ↔ SEINE & RHÔNE ↔ HALLSTATT ↔ MASSALIA",
    goods: "Cornish tin ingots, Hallstatt rock salt, iron blades, Greek wine craters & coral",
    linkedCivIds: ["hallstatt-celts", "classical-greece", "etruscan", "tartessos"],
    color: "#22c55e",
    summary:
      "Carrying Cornish tin and Alpine rock salt down France's river valleys to the Greek port of Massalia (Marseille), Celtic trade chiefs imported towering Greek bronze wine vessels into Central Europe.",
    waypoints: [
      [-5.25, 50.15], // Cornwall tin mines
      [1.1, 49.4], // Seine mouth
      [4.5, 47.9], // Vix / Burgundy
      [5.37, 43.3], // Massalia (Marseille)
      [13.65, 47.56], // Hallstatt salt mines
    ],
  },
  {
    id: "grand-canal-china",
    name: "Grand Canal of China",
    startYear: 605,
    endYear: 1500,
    activeLabel: "605 – 1500+ CE",
    endpoints: "HANGZHOU (YANGTZE) ↔ LUOYANG ↔ BEIJING",
    goods: "Southern rice harvests, silk bolts, porcelain, tea, salt & imperial tax grain",
    linkedCivIds: ["three-kingdoms-jin", "tang-china", "song-china", "liao-jin-yuan", "ming-china"],
    color: "#f43f5e",
    summary:
      "At 1,776 km the world's longest artificial waterway, built by the Sui and expanded by Tang, Song, Yuan, and Ming engineers to feed northern capitals with the rice surplus of the Yangtze Delta.",
    waypoints: [
      [120.15, 30.27], // Hangzhou
      [119.4, 32.4], // Yangzhou (Yangtze crossing)
      [117.18, 34.26], // Xuzhou
      [116.5, 36.8], // Shandong summit
      [117.2, 39.1], // Tianjin
      [116.4, 39.9], // Beijing
    ],
  },
  {
    id: "chaco-canyon-roads",
    name: "Chaco Canyon Road Network",
    startYear: 850,
    endYear: 1250,
    activeLabel: "~850 – 1250 CE",
    endpoints: "SALMON RUIN ↔ PUEBLO BONITO ↔ AZTEC & SOUTHERN OUTLIERS",
    goods: "Turquoise, timber beams, scarlet macaws, cacao & obsidian",
    linkedCivIds: ["ancestral-puebloans"],
    color: "#fb923c",
    summary:
      "Engineered up to 9 meters wide with stone stairs carved straight up canyon cliffs, Chaco's monumental avenues linked over 150 Great Houses across the American Southwest.",
    waypoints: [
      [-107.98, 36.84], // Aztec / Great North Road
      [-107.96, 36.06], // Pueblo Bonito (Chaco Canyon)
      [-108.5, 35.5], // Western outlier
      [-107.6, 35.05], // Southern corridor toward Acoma
    ],
  },
  {
    id: "venetian-levant-spice",
    name: "Venetian–Genoese Mediterranean & Black Sea Route",
    startYear: 1000,
    endYear: 1500,
    activeLabel: "~1000 – 1500 CE",
    endpoints: "VENICE & GENOA ↔ ALEXANDRIA ↔ CONSTANTINOPLE ↔ CAFFA",
    goods: "Eastern spices, silk, sugar, alum, Venetian glass, wool & silver florins",
    linkedCivIds: ["renaissance-italy", "byzantine", "umayyad-fatimid", "ottoman", "mongol"],
    color: "#6366f1",
    summary:
      "Armed convoys of Venetian muda galleys and Genoese cogs linked Italian banking republics directly to Mamluk Alexandria and Black Sea Silk Road termini, financing the Italian Renaissance.",
    waypoints: [
      [12.32, 45.44], // Venice
      [18.1, 42.6], // Adriatic / Ragusa
      [25.1, 35.3], // Crete (Candia)
      [29.92, 31.2], // Alexandria
      [28.98, 41.01], // Constantinople
      [35.38, 45.03], // Caffa (Crimea)
    ],
  },
  {
    id: "portuguese-africa-india",
    name: "Portuguese Atlantic–Indian Ocean Route",
    startYear: 1480,
    endYear: 1500,
    activeLabel: "1488 – 1498 CE",
    endpoints: "LISBON ↔ CAPE OF GOOD HOPE ↔ MOMBASA ↔ CALICUT",
    goods: "Direct Atlantic spice trade, silver, copper, Malabar pepper & cinnamon",
    linkedCivIds: ["renaissance-italy", "swahili-coast", "vijayanagara"],
    color: "#38bdf8",
    summary:
      "Rounding Africa's Cape of Good Hope in 1488 and reaching Calicut under Vasco da Gama in 1498, Portuguese caravels opened the first all-sea route bypassing Ottoman and Venetian middlemen.",
    waypoints: [
      [-9.14, 38.72], // Lisbon
      [-17.45, 14.69], // Cape Verde
      [18.42, -34.36], // Cape of Good Hope
      [40.73, -15.03], // Mozambique Island
      [39.67, -4.04], // Mombasa
      [75.78, 11.25], // Calicut
    ],
  },
];

export function getActiveTradeRoutesForYear(year) {
  return ANCIENT_TRADE_ROUTES.filter(
    (route) => year >= route.startYear && year <= route.endYear
  );
}
