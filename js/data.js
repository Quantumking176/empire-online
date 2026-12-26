// Game Catalog & Balance Data (Original Branding)

export const BUSINESS_CATEGORIES = [
  {
    id: 'shop',
    name: 'Shop',
    icon: '🛒',
    color: 'linear-gradient(135deg, #22c55e, #16a34a)',
    cost: 4899,
    baseIncome: 650,
    upgradeBase: 6200,
    upgradeMult: 1.55,
    incomeMult: 1.48,
    maxStage: 20,
    desc: 'Local retail chain with steady hourly cash flow.'
  },
  {
    id: 'taxi',
    name: 'Taxi company',
    icon: '🚕',
    color: 'linear-gradient(135deg, #facc15, #f59e0b)',
    cost: 9999,
    baseIncome: 1500,
    upgradeBase: 12000,
    upgradeMult: 1.58,
    incomeMult: 1.5,
    maxStage: 20,
    desc: 'Urban rideshare fleet earning nonstop fares.'
  },
  {
    id: 'shipping',
    name: 'Shipping company',
    icon: '🚚',
    color: 'linear-gradient(135deg, #fb923c, #ea580c)',
    cost: 19899,
    baseIncome: 3400,
    upgradeBase: 26000,
    upgradeMult: 1.6,
    incomeMult: 1.52,
    maxStage: 25,
    desc: 'City & intercity freight logistics network.'
  },
  {
    id: 'factory',
    name: 'Factory',
    icon: '🏭',
    color: 'linear-gradient(135deg, #60a5fa, #2563eb)',
    cost: 24999,
    baseIncome: 4800,
    upgradeBase: 32000,
    upgradeMult: 1.62,
    incomeMult: 1.54,
    maxStage: 50,
    desc: 'High-volume manufacturing plant.'
  },
  {
    id: 'construction',
    name: 'Construction Company',
    icon: '🏗️',
    color: 'linear-gradient(135deg, #f87171, #dc2626)',
    cost: 35400,
    baseIncome: 7900,
    upgradeBase: 48000,
    upgradeMult: 1.62,
    incomeMult: 1.56,
    maxStage: 30,
    desc: 'Residential & commercial building contracts.'
  },
  {
    id: 'car_dealer',
    name: 'Car dealership',
    icon: '🚘',
    color: 'linear-gradient(135deg, #374151, #111827)',
    cost: 40000,
    baseIncome: 9200,
    upgradeBase: 55000,
    upgradeMult: 1.62,
    incomeMult: 1.55,
    maxStage: 25,
    desc: 'Showroom trading everyday & exotic vehicles.'
  },
  {
    id: 'it',
    name: 'IT company',
    icon: '💻',
    color: 'linear-gradient(135deg, #8b5cf6, #5b21b6)',
    cost: 350000,
    baseIncome: 92000,
    upgradeBase: 420000,
    upgradeMult: 1.68,
    incomeMult: 1.62,
    maxStage: 30,
    desc: 'Software house shipping apps, cloud & AAA games.'
  },
  {
    id: 'bank',
    name: 'Bank',
    icon: '🏛️',
    color: 'linear-gradient(135deg, #94a3b8, #475569)',
    cost: 10000000,
    baseIncome: 2800000,
    upgradeBase: 14000000,
    upgradeMult: 1.72,
    incomeMult: 1.65,
    maxStage: 35,
    isBank: true,
    desc: 'Set deposit & loan rates. Friends can deposit & borrow from your bank!'
  },
  {
    id: 'sports',
    name: 'Sports Club',
    icon: '⚽',
    color: 'linear-gradient(135deg, #a855f7, #9f1239)',
    cost: 40000000,
    baseIncome: 9500000,
    upgradeBase: 50000000,
    upgradeMult: 1.7,
    incomeMult: 1.62,
    maxStage: 30,
    desc: 'Grow club rating, sponsors & compete in leagues.'
  },
  {
    id: 'oil',
    name: 'Oil and Gas Company',
    icon: '🛢️',
    color: 'linear-gradient(135deg, #14b8a6, #0f172a)',
    cost: 1500000000,
    baseIncome: 420000000,
    upgradeBase: 2100000000,
    upgradeMult: 1.74,
    incomeMult: 1.68,
    maxStage: 30,
    desc: 'Energy giant pumping massive hourly revenue.'
  },
  {
    id: 'airlines',
    name: 'Airlines',
    icon: '✈️',
    color: 'linear-gradient(135deg, #38bdf8, #0284c7)',
    cost: 13000000000,
    baseIncome: 3800000000,
    upgradeBase: 18000000000,
    upgradeMult: 1.78,
    incomeMult: 1.7,
    maxStage: 30,
    desc: 'Global passenger & cargo aviation empire.'
  }
];

export const BUSINESS_MERGERS = [
  {
    id: 'clothing_brand',
    name: 'Clothing brand',
    icon: '👕',
    color: 'linear-gradient(135deg, #a21caf, #581c87)',
    openCost: 3000000,
    incomePerHour: 2400000,
    reqs: [
      { type: 'bizStage', bizId: 'shop', label: 'Shop stage', target: 10 },
      { type: 'bizStage', bizId: 'shipping', label: 'Shipping stage', target: 6 },
      { type: 'bizStage', bizId: 'factory', label: 'Factory stage', target: 10 }
    ],
    effect: 'Merges into a global fashion house earning $2.4M/hr base.'
  },
  {
    id: 'hotel_industry',
    name: 'Hotel industry',
    icon: '🏨',
    color: 'linear-gradient(135deg, #14b8a6, #0f766e)',
    openCost: 10000000,
    incomePerHour: 12000000,
    reqs: [
      { type: 'bizEarned', bizId: 'taxi', label: 'Taxi earned', target: 5000000 },
      { type: 'reValue', label: 'Real estate value', target: 5000000 },
      { type: 'islands', label: 'Islands owned', target: 1 }
    ],
    effect: 'Luxury resort chain earning $12M/hr base.'
  },
  {
    id: 'space_agency',
    name: 'Space agency',
    icon: '🚀',
    color: 'linear-gradient(135deg, #2563eb, #1e3a8a)',
    openCost: 450000000,
    incomePerHour: 195000000,
    reqs: [
      { type: 'bizStage', bizId: 'factory', label: 'Factory stage', target: 15 },
      { type: 'bizStage', bizId: 'shipping', label: 'Shipping stage', target: 12 },
      { type: 'bizEarned', bizId: 'construction', label: 'Construction earned', target: 60000000 }
    ],
    effect: 'Orbital launch conglomerate earning $195M/hr base.'
  },
  {
    id: 'blockchain_platform',
    name: 'Blockchain platform',
    icon: '🕸️',
    color: 'linear-gradient(135deg, #4f46e5, #1e1b4b)',
    openCost: 500000000,
    incomePerHour: 290000000,
    reqs: [
      { type: 'bizEarned', bizId: 'it', label: 'IT company earned', target: 1000000000 },
      { type: 'cryptoValue', label: 'Crypto portfolio', target: 1000000000 }
    ],
    effect: 'Web3 settlement network earning $290M/hr base.'
  },
  {
    id: 'holding_company',
    name: 'Holding company',
    icon: '🏢',
    color: 'linear-gradient(135deg, #78350f, #451a03)',
    openCost: 5000000000,
    incomePerHour: 8700000000,
    reqs: [
      { type: 'bankVault', label: 'Bank vault value', target: 420000000000 },
      { type: 'stockValue', label: 'Share portfolio', target: 40000000000 }
    ],
    effect: 'Apex corporate titan earning $8.7B/hr steady.'
  }
];

export const STOCKS = [
  { id: 'adnd', name: 'AD&D', ticker: 'ADND', sector: 'Telecom', color: '#0ea5e9', price: 24.5, dividendPct: 5.32, totalShares: 500000000, volatility: 0.014, tag: 'stable' },
  { id: 'callgade', name: 'Callgade', ticker: 'CLGD', sector: 'Consumer', color: '#2563eb', price: 62.4, dividendPct: 1.85, totalShares: 320000000, volatility: 0.028, tag: 'growth' },
  { id: 'renolt', name: 'Renolt', ticker: 'RNLT', sector: 'Auto', color: '#64748b', price: 41.86, dividendPct: 0.92, totalShares: 295000000, volatility: 0.018 },
  { id: 'hendaji', name: 'Hendaji', ticker: 'HNDJ', sector: 'Auto', color: '#1e3a8a', price: 170.16, dividendPct: 2.15, totalShares: 180000000, volatility: 0.019 },
  { id: 'toyoda', name: 'Toyoda', ticker: 'TYDA', sector: 'Auto', color: '#475569', price: 17.23, dividendPct: 3.4, totalShares: 600000000, volatility: 0.012, tag: 'stable' },
  { id: 'marcedes', name: 'Marcedes', ticker: 'MRCD', sector: 'Auto', color: '#334155', price: 108.99, dividendPct: 2.95, totalShares: 240000000, volatility: 0.017 },
  { id: 'dmw', name: 'DMW', ticker: 'DMW', sector: 'Auto', color: '#ef4444', price: 110.02, dividendPct: 3.1, totalShares: 220000000, volatility: 0.016 },
  { id: 'fort', name: 'Fort Motors', ticker: 'FORT', sector: 'Auto', color: '#1d4ed8', price: 17.09, dividendPct: 4.12, totalShares: 700000000, volatility: 0.015, tag: 'stable' },
  { id: 'volgs', name: 'Volgswagon', ticker: 'VLGS', sector: 'Auto', color: '#1e40af', price: 213.06, dividendPct: 2.75, totalShares: 190000000, volatility: 0.018 },
  { id: 'apextech', name: 'ApexTech', ticker: 'APXT', sector: 'Tech', color: '#7c3aed', price: 184.5, dividendPct: 0.72, totalShares: 400000000, volatility: 0.032, tag: 'growth' },
  { id: 'novasoft', name: 'NovaSoft', ticker: 'NVST', sector: 'Tech', color: '#0284c7', price: 328.9, dividendPct: 1.15, totalShares: 310000000, volatility: 0.026, tag: 'growth' },
  { id: 'heliosoil', name: 'Helios Oil', ticker: 'HLOS', sector: 'Energy', color: '#0f766e', price: 96.2, dividendPct: 4.65, totalShares: 380000000, volatility: 0.022, tag: 'stable' },
  { id: 'pulsemed', name: 'PulseMed', ticker: 'PLSM', sector: 'Health', color: '#ec4899', price: 78.4, dividendPct: 2.4, totalShares: 260000000, volatility: 0.021 },
  { id: 'voltdrive', name: 'VoltDrive', ticker: 'VLTD', sector: 'EV', color: '#dc2626', price: 245.1, dividendPct: 0.0, totalShares: 210000000, volatility: 0.041, tag: 'growth' },
  { id: 'apexbank', name: 'GlobalBank', ticker: 'GLBK', sector: 'Finance', color: '#334155', price: 54.8, dividendPct: 4.88, totalShares: 450000000, volatility: 0.015, tag: 'stable' },
  { id: 'orbitalx', name: 'OrbitalX', ticker: 'ORBX', sector: 'Space', color: '#0f172a', price: 142.3, dividendPct: 0.25, totalShares: 150000000, volatility: 0.038, tag: 'growth' }
];

export const CRYPTOS = [
  { id: 'btc', name: 'Bitcoin', symbol: 'BTC', color: '#f59e0b', price: 41028.35, supply: 21000000, volatility: 0.026 },
  { id: 'eth', name: 'Ethereum', symbol: 'ETH', color: '#6366f1', price: 2544.27, supply: 120000000, volatility: 0.031 },
  { id: 'ada', name: 'Cardano', symbol: 'ADA', color: '#2563eb', price: 0.42, supply: 45000000000, volatility: 0.042 },
  { id: 'xpr', name: 'XPR', symbol: 'XPR', color: '#111827', price: 0.39, supply: 100000000000, volatility: 0.038 },
  { id: 'sol', name: 'Solana', symbol: 'SOL', color: '#14b8a6', price: 46.0, supply: 550000000, volatility: 0.048 },
  { id: 'dot', name: 'Polkadot', symbol: 'DOT', color: '#db2777', price: 11.79, supply: 1300000000, volatility: 0.036 },
  { id: 'doge', name: 'Dogecoin', symbol: 'DOGE', color: '#ca8a04', price: 0.09, supply: 140000000000, volatility: 0.062 },
  { id: 'avax', name: 'Avalanche', symbol: 'AVAX', color: '#ef4444', price: 28.78, supply: 720000000, volatility: 0.044 },
  { id: 'ltc', name: 'Litecoin', symbol: 'LTC', color: '#64748b', price: 80.98, supply: 84000000, volatility: 0.029 },
  { id: 'trb', name: 'ExxCoin', symbol: 'EXX', color: '#334155', price: 1213.18, supply: 2600000, volatility: 0.052 }
];

export const REAL_ESTATE = [
  { id: 're_detroit', name: 'Detroit, Michigan', tier: 'House', price: 25000, rentPerHour: 195, grad: 'linear-gradient(135deg, #64748b, #334155)' },
  { id: 're_cleveland', name: 'Cleveland, Ohio', tier: 'House', price: 32000, rentPerHour: 260, grad: 'linear-gradient(135deg, #475569, #1e293b)' },
  { id: 're_tampa', name: 'Tampa, Florida', tier: 'Duplex', price: 85000, rentPerHour: 760, grad: 'linear-gradient(135deg, #0284c7, #0369a1)' },
  { id: 're_austin', name: 'Austin, Texas', tier: 'Townhouse', price: 210000, rentPerHour: 1950, grad: 'linear-gradient(135deg, #d97706, #b45309)' },
  { id: 're_lisbon', name: 'Lisbon, Portugal', tier: 'Loft', price: 480000, rentPerHour: 4600, grad: 'linear-gradient(135deg, #0d9488, #0f766e)' },
  { id: 're_miami', name: 'Miami Beach, Florida', tier: 'Villa', price: 1250000, rentPerHour: 12800, grad: 'linear-gradient(135deg, #06b6d4, #0284c7)' },
  { id: 're_tokyo', name: 'Shibuya, Tokyo', tier: 'Penthouse', price: 3900000, rentPerHour: 42000, grad: 'linear-gradient(135deg, #6366f1, #4338ca)' },
  { id: 're_paris', name: 'Champs-Élysées, Paris', tier: 'Boutique Block', price: 9800000, rentPerHour: 112000, grad: 'linear-gradient(135deg, #ec4899, #be185d)' },
  { id: 're_london', name: 'Mayfair, London', tier: 'Estate', price: 28000000, rentPerHour: 340000, grad: 'linear-gradient(135deg, #1d4ed8, #1e3a8a)' },
  { id: 're_dubai', name: 'Palm Marina, Dubai', tier: 'Sky Villa', price: 85000000, rentPerHour: 1080000, grad: 'linear-gradient(135deg, #f59e0b, #0f172a)' },
  { id: 're_nyc', name: 'Manhattan Tower, NYC', tier: 'Skyscraper', price: 420000000, rentPerHour: 5600000, grad: 'linear-gradient(135deg, #334155, #0f172a)' },
  { id: 're_monaco', name: 'Harbor Spire, Monaco', tier: 'Landmark', price: 1950000000, rentPerHour: 28500000, grad: 'linear-gradient(135deg, #059669, #064e3b)' }
];

export const CARS = [
  { id: 'car_ciwic', name: 'Honta Ciwic Old', price: 2250, tier: 'Starter', icon: '🚗' },
  { id: 'car_sonni', name: 'Chevy Sonni', price: 3000, tier: 'Compact', icon: '🚙' },
  { id: 'car_focas', name: 'Fort Focas Old', price: 3500, tier: 'Hatch', icon: '🚗' },
  { id: 'car_gt', name: 'Apex GT Coupe', price: 85000, tier: 'Sport', icon: '🏎️' },
  { id: 'car_v8', name: 'Marcedes AMG V8', price: 215000, tier: 'Luxury', icon: '🚘' },
  { id: 'car_hyper', name: 'Solara HyperX', price: 3200000, tier: 'Hypercar', icon: '🏎️' },
  { id: 'car_crown', name: 'Imperial Sovereign', price: 14500000, tier: 'Collector', icon: '👑' }
];

export const AIRCRAFT = [
  { id: 'air_cezna', name: 'Cezna 150', price: 45000, tier: 'Propeller', icon: '🛩️' },
  { id: 'air_heli', name: 'Robertson Z44', price: 124000, tier: 'Helicopter', icon: '🚁' },
  { id: 'air_d36', name: 'Banansa D36', price: 700000, tier: 'TurboProp', icon: '🛩️' },
  { id: 'air_jet', name: 'LearNova 60', price: 9500000, tier: 'Light Jet', icon: '✈️' },
  { id: 'air_g550', name: 'GulfStar D550', price: 42000000, tier: 'Heavy Jet', icon: '✈️' },
  { id: 'air_vip', name: 'AirBus Sovereign', price: 290000000, tier: 'Airliner', icon: '🛫' }
];

export const YACHTS = [
  { id: 'yt_mundo', name: 'MundoMarine', price: 20500000, tier: 'Motor Yacht', icon: '🛥️' },
  { id: 'yt_pel', name: 'Pelorius', price: 275000000, tier: 'Superyacht', icon: '🚢' },
  { id: 'yt_saed', name: 'Al Saed Sovereign', price: 300000000, tier: 'Megayacht', icon: '🛳️' },
  { id: 'yt_titan', name: 'Azure Monarch', price: 950000000, tier: 'Giga Yacht', icon: '🚢' }
];

export const ISLANDS = [
  { id: 'isl_caye', name: 'Caye Chapel', price: 23000000, location: 'Caribbean', icon: '🏝️' },
  { id: 'isl_ferr', name: 'Isla de Sa Ferradura', price: 39700000, location: 'Mediterranean', icon: '🏝️' },
  { id: 'isl_aegean', name: 'North Aegean Island', price: 92000000, location: 'Aegean Sea', icon: '🏝️' },
  { id: 'isl_emerald', name: 'Emerald Atoll', price: 480000000, location: 'Pacific', icon: '🏝️' },
  { id: 'isl_sovereign', name: 'Sovereign Crown Reef', price: 2800000000, location: 'Private Sanctuary', icon: '🏝️' }
];

export const COLLECTIONS = [
  {
    id: 'coins',
    name: 'Coins',
    emoji: '🪙',
    items: [
      { id: 'col_c1', name: 'Ancient Silver Denarius', price: 15000 },
      { id: 'col_c2', name: 'Gold Double Eagle 1933', price: 180000 },
      { id: 'col_c3', name: 'Royal Sovereign Mint', price: 950000 },
      { id: 'col_c4', name: 'Platinum Empire Coin', price: 8500000 }
    ]
  },
  {
    id: 'paintings',
    name: 'Paintings',
    emoji: '🎨',
    items: [
      { id: 'col_p1', name: 'Harbor at Dusk', price: 75000 },
      { id: 'col_p2', name: 'Golden Valley Study', price: 640000 },
      { id: 'col_p3', name: 'Midnight Boulevard', price: 4200000 },
      { id: 'col_p4', name: 'The Tycoon Portrait', price: 36000000 }
    ]
  },
  {
    id: 'unique',
    name: 'Unique items',
    emoji: '🔖',
    items: [
      { id: 'col_u1', name: 'Signed Rocket Nozzle', price: 2500000 },
      { id: 'col_u2', name: 'Imperial Desk Globe', price: 14000000 },
      { id: 'col_u3', name: 'First Edition Ledger', price: 120000000 }
    ]
  },
  {
    id: 'retro',
    name: 'Retro cars',
    emoji: '🚗',
    items: [
      { id: 'col_r1', name: '1958 Silver Arrow', price: 320000 },
      { id: 'col_r2', name: '1964 Coastline Spyder', price: 1850000 },
      { id: 'col_r3', name: '1971 Grand Tourer', price: 11500000 }
    ]
  },
  {
    id: 'jewels',
    name: 'Jewels',
    emoji: '👑',
    items: [
      { id: 'col_j1', name: 'Emerald Signet Ring', price: 110000 },
      { id: 'col_j2', name: 'Royal Sapphire Tiara', price: 4800000 },
      { id: 'col_j3', name: 'Starlight Diamond Set', price: 65000000 }
    ]
  },
  {
    id: 'stamps',
    name: 'Stamps',
    emoji: '📮',
    items: [
      { id: 'col_s1', name: 'Inverted Biplane Stamp', price: 95000 },
      { id: 'col_s2', name: 'Crimson Crown Issue', price: 780000 },
      { id: 'col_s3', name: 'One-Cent Guiana Rare', price: 9200000 }
    ]
  },
  {
    id: 'nft',
    name: 'NFT',
    emoji: '🖼️',
    items: [
      { id: 'col_n1', name: 'Neo Punk #04', price: 45000 },
      { id: 'col_n2', name: 'Neo Monarch #12', price: 290000 },
      { id: 'col_n3', name: 'Red Moon Genesis', price: 1600000 },
      { id: 'col_n4', name: 'Golden Shiba #01', price: 8500000 },
      { id: 'col_n5', name: 'Crystal Cube Vault', price: 42000000 }
    ]
  }
];

export const INSIGNIAS = [
  { id: 'richman', name: 'RichMan', icon: '💼', color: 'linear-gradient(135deg, #0d9488, #1e293b)', req: 'Reach $1M Fortune' },
  { id: 'investor', name: 'Investor', icon: '📈', color: 'linear-gradient(135deg, #64748b, #334155)', req: 'Own 10+ stock companies & $10M in shares' },
  { id: 'empire', name: 'Business Empire', icon: '🏦', color: 'linear-gradient(135deg, #ef4444, #f97316)', req: 'Earn $100M+ total from businesses' },
  { id: 'monopoly', name: 'Monopoly', icon: '🛡️', color: 'linear-gradient(135deg, #6366f1, #0ea5e9)', req: 'Reach $500M+ Fortune & 1 merger' },
  { id: 'owner', name: 'The Owner', icon: '💵', color: 'linear-gradient(135deg, #eab308, #475569)', req: 'Reach $50B+ total Fortune' }
];

export const MARKET_EVENTS = [
  { id: 'tech_boom', label: '🚀 Tech Boom: Tech & EV stocks surging!', target: 'tech', mult: 1.045 },
  { id: 'oil_spike', label: '🛢️ Energy Surge: Oil & Gas jumping!', target: 'energy', mult: 1.05 },
  { id: 'crypto_rally', label: '📈 Crypto Rally: Coins pumping worldwide!', target: 'crypto', mult: 1.06 },
  { id: 'crypto_dip', label: '🔻 Crypto Flash Dip: Volatile sell-off!', target: 'crypto', mult: 0.94 },
  { id: 'bull_run', label: '🔥 Bull Market: All stocks climbing!', target: 'stocks', mult: 1.028 },
  { id: 'rate_hike', label: '🏦 Rate Hike: Slight market pullback!', target: 'stocks', mult: 0.978 }
];

export const ALL_COLLECTION_ITEMS = COLLECTIONS.flatMap(c =>
  c.items.map(item => ({ ...item, catId: c.id, catName: c.name, emoji: c.emoji }))
);

export const ALL_VEHICLES = [
  ...CARS.map(v => ({ ...v, kind: 'car' })),
  ...AIRCRAFT.map(v => ({ ...v, kind: 'aircraft' })),
  ...YACHTS.map(v => ({ ...v, kind: 'yacht' }))
];
