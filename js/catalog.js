/* Shop catalog, walk-in price book, search aliases, and the rates Jace
   already approved. Harvest still reads the same lists out of app.js, so
   this file is the live copy the new screens use. Keep the numbers in
   step with app.js if a rate ever moves. */

export const CATALOG = [
  {
    "id": "guns",
    "label": "Firearms",
    "ltv": 50,
    "driver": "Model and caliber. Age barely matters — an old Model 70 can beat a new one.",
    "killer": "Bad bore. Oddball caliber nobody around here stocks.",
    "brand": {
      "on": true,
      "hi": "Premium maker",
      "mid": "Standard maker",
      "lo": "Budget / off brand"
    },
    "complete": {
      "on": true,
      "label": "Magazine, choke tubes, case"
    },
    "items": [
      {
        "id": "g1",
        "name": "Pump shotgun",
        "value": 200,
        "liq": "fast"
      },
      {
        "id": "g2",
        "name": "Semi-auto shotgun",
        "value": 400,
        "liq": "fast"
      },
      {
        "id": "g3",
        "name": "Bolt-action rifle",
        "value": 275,
        "liq": "fast"
      },
      {
        "id": "g4",
        "name": "Lever-action rifle",
        "value": 450,
        "liq": "fast"
      },
      {
        "id": "g5",
        "name": "AR-15 / modern sporting rifle",
        "value": 650,
        "liq": "normal"
      },
      {
        "id": "g6",
        "name": ".22 rifle",
        "value": 175,
        "liq": "fast"
      },
      {
        "id": "g7",
        "name": "Semi-auto pistol",
        "value": 300,
        "liq": "fast"
      },
      {
        "id": "g8",
        "name": "Revolver",
        "value": 325,
        "liq": "fast"
      },
      {
        "id": "g9",
        "name": "Muzzleloader",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "g10",
        "name": "Semi-auto rifle — hunting",
        "value": 450,
        "liq": "normal"
      }
    ]
  },
  {
    "id": "power",
    "label": "Outdoor power",
    "ltv": 35,
    "driver": "Brand tier first, then does it start. Pro saws are worth three of a box-store saw.",
    "killer": "Won't start. Then it's parts, not a tool.",
    "brand": {
      "on": true,
      "hi": "Stihl / Husqvarna / Echo",
      "mid": "Mid grade",
      "lo": "Poulan / Craftsman / no name"
    },
    "complete": {
      "on": true,
      "label": "Bar, chain, guards"
    },
    "items": [
      {
        "id": "p1",
        "name": "Chainsaw",
        "value": 180,
        "liq": "fast"
      },
      {
        "id": "p2",
        "name": "String trimmer",
        "value": 110,
        "liq": "fast"
      },
      {
        "id": "p3",
        "name": "Backpack blower",
        "value": 200,
        "liq": "normal"
      },
      {
        "id": "p4",
        "name": "Push mower",
        "value": 90,
        "liq": "fast"
      },
      {
        "id": "p5",
        "name": "Riding mower",
        "value": 500,
        "liq": "normal"
      },
      {
        "id": "p6",
        "name": "Pressure washer",
        "value": 125,
        "liq": "normal"
      },
      {
        "id": "p7",
        "name": "Generator — 3.5 to 7.5kW",
        "value": 350,
        "liq": "fast"
      }
    ]
  },
  {
    "id": "tools",
    "label": "Tools",
    "ltv": 35,
    "driver": "Brand tier, then completeness. Battery and charger are half the value of a cordless tool.",
    "killer": "Bare tool with no battery, or a battery that won't hold a charge. Worth a third.",
    "brand": {
      "on": true,
      "hi": "DeWalt / Milwaukee / Makita",
      "mid": "Ryobi / Ridgid",
      "lo": "Harbor Freight / no name"
    },
    "complete": {
      "on": true,
      "label": "Battery, charger, case"
    },
    "items": [
      {
        "id": "t1",
        "name": "Cordless drill / driver",
        "value": 110,
        "liq": "fast"
      },
      {
        "id": "t2",
        "name": "Impact wrench",
        "value": 130,
        "liq": "fast"
      },
      {
        "id": "t3",
        "name": "Angle grinder",
        "value": 45,
        "liq": "normal"
      },
      {
        "id": "t4",
        "name": "Air compressor — pancake",
        "value": 70,
        "liq": "normal"
      },
      {
        "id": "t5",
        "name": "Air compressor — 60 gal upright",
        "value": 250,
        "liq": "slow"
      },
      {
        "id": "t6",
        "name": "MIG welder — 110v",
        "value": 250,
        "liq": "normal"
      },
      {
        "id": "t7",
        "name": "Rolling tool box",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "t8",
        "name": "Framing nailer",
        "value": 120,
        "liq": "normal"
      }
    ]
  },
  {
    "id": "hunt",
    "label": "Hunting & fishing",
    "ltv": 40,
    "driver": "Brand tier on glass. Leupold and Vortex hold their money; Tasco does not.",
    "killer": "Fogged or scratched glass. Seasonal — thin money in spring.",
    "brand": {
      "on": true,
      "hi": "Leupold / Vortex / Zeiss",
      "mid": "Bushnell / Nikon",
      "lo": "Tasco / no name"
    },
    "complete": {
      "on": true,
      "label": "Rings, caps, case"
    },
    "items": [
      {
        "id": "h1",
        "name": "Rifle scope",
        "value": 120,
        "liq": "fast"
      },
      {
        "id": "h2",
        "name": "Binoculars",
        "value": 70,
        "liq": "normal"
      },
      {
        "id": "h3",
        "name": "Rangefinder",
        "value": 110,
        "liq": "normal"
      },
      {
        "id": "h4",
        "name": "Trail camera",
        "value": 45,
        "liq": "fast"
      },
      {
        "id": "h5",
        "name": "Compound bow",
        "value": 426,
        "liq": "slow"
      },
      {
        "id": "h6",
        "name": "Crossbow",
        "value": 250,
        "liq": "normal"
      },
      {
        "id": "h7",
        "name": "Rod & reel combo",
        "value": 70,
        "liq": "fast"
      },
      {
        "id": "h8",
        "name": "Trolling motor",
        "value": 250,
        "liq": "normal"
      },
      {
        "id": "h9",
        "name": "Outboard — 9.9 to 25hp",
        "value": 900,
        "liq": "slow"
      }
    ]
  },
  {
    "id": "elec",
    "label": "Electronics",
    "ltv": 25,
    "driver": "Age. Model year is nearly the whole equation — two years old is half price.",
    "killer": "Won't power up, or it is locked to an account nobody can sign out of. Anything with a screen: look for cracks and dead pixels before you talk money.",
    "brand": {
      "on": true,
      "hi": "Apple / Samsung flagship",
      "mid": "Mainstream",
      "lo": "Off brand"
    },
    "complete": {
      "on": true,
      "label": "Charger, cables, remote",
      "mult": 0.9
    },
    "items": [
      {
        "id": "e1",
        "name": "TV — smart, any size",
        "value": 175,
        "liq": "normal"
      },
      {
        "id": "e2",
        "name": "Laptop",
        "value": 311,
        "liq": "normal"
      },
      {
        "id": "e3",
        "name": "Tablet",
        "value": 150,
        "liq": "normal"
      },
      {
        "id": "e4",
        "name": "Smartphone",
        "value": 200,
        "liq": "fast"
      },
      {
        "id": "e5",
        "name": "Game console — current gen",
        "value": 225,
        "liq": "fast"
      },
      {
        "id": "e5a",
        "name": "Game console — last gen (PS4 / Xbox One)",
        "value": 144,
        "liq": "normal"
      },
      {
        "id": "e5b",
        "name": "Game console — 2005–2012 (PS3 / 360 / Wii)",
        "value": 94,
        "liq": "normal"
      },
      {
        "id": "e5c",
        "name": "Game console — retro, pre-2001",
        "value": 119,
        "liq": "slow"
      },
      {
        "id": "e5d",
        "name": "Handheld — retro (Game Boy / DS / PSP)",
        "value": 75,
        "liq": "slow"
      },
      {
        "id": "e6",
        "name": "Bluetooth / smart speaker",
        "value": 50,
        "liq": "normal"
      },
      {
        "id": "e7",
        "name": "Car audio — amp & sub",
        "value": 80,
        "liq": "slow"
      }
    ]
  },
  {
    "id": "appl",
    "label": "Appliances & household",
    "ltv": 33,
    "driver": "Age and whether it runs. Anything over ten years old is scrap with a cord on it.",
    "killer": "Won't power up, or it's built-in and you'd have to pull it out of a wall. Rust, mold, smell — pass.",
    "brand": {
      "on": true,
      "hi": "Speed Queen / Sub-Zero / Bosch",
      "mid": "Whirlpool / Maytag / LG / Samsung / GE",
      "lo": "Kenmore / Frigidaire / Amana / Hotpoint / no name"
    },
    "complete": {
      "on": true,
      "label": "Racks, shelves, hoses, remote"
    },
    "items": [
      {
        "id": "a1",
        "name": "Range / oven",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "a2",
        "name": "Refrigerator",
        "value": 240,
        "liq": "slow"
      },
      {
        "id": "a3",
        "name": "Washer",
        "value": 175,
        "liq": "normal"
      },
      {
        "id": "a4",
        "name": "Dryer",
        "value": 175,
        "liq": "normal"
      },
      {
        "id": "a5",
        "name": "Washer & dryer pair",
        "value": 375,
        "liq": "normal"
      },
      {
        "id": "a6",
        "name": "Chest freezer",
        "value": 120,
        "liq": "normal"
      },
      {
        "id": "a7",
        "name": "Window air conditioner",
        "value": 80,
        "liq": "fast"
      },
      {
        "id": "a8",
        "name": "Microwave",
        "value": 35,
        "liq": "slow"
      },
      {
        "id": "a9",
        "name": "Sewing machine",
        "value": 70,
        "liq": "slow"
      },
      {
        "id": "a10",
        "name": "Vacuum cleaner",
        "value": 60,
        "liq": "normal"
      }
    ]
  },
  {
    "id": "music",
    "label": "Instruments",
    "ltv": 35,
    "driver": "Brand and model, more than anything else on this list.",
    "killer": "Cracked neck, warped top. Unfixable and unsellable.",
    "brand": {
      "on": true,
      "hi": "Fender / Gibson / Martin",
      "mid": "Squier / Epiphone / Yamaha",
      "lo": "No name"
    },
    "complete": {
      "on": true,
      "label": "Case, cable, strap"
    },
    "items": [
      {
        "id": "m1",
        "name": "Acoustic guitar",
        "value": 124,
        "liq": "slow"
      },
      {
        "id": "m2",
        "name": "Electric guitar",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "m3",
        "name": "Amplifier",
        "value": 169,
        "liq": "slow"
      },
      {
        "id": "m4",
        "name": "Bass guitar",
        "value": 175,
        "liq": "slow"
      },
      {
        "id": "m5",
        "name": "Keyboard / digital piano",
        "value": 138,
        "liq": "slow"
      },
      {
        "id": "m6",
        "name": "Drum kit",
        "value": 250,
        "liq": "slow"
      },
      {
        "id": "m7",
        "name": "Saxophone",
        "value": 375,
        "liq": "slow"
      },
      {
        "id": "m8",
        "name": "Band instrument — school",
        "value": 112,
        "liq": "slow"
      },
      {
        "id": "m9",
        "name": "Violin / fiddle",
        "value": 100,
        "liq": "slow"
      },
      {
        "id": "m10",
        "name": "PA / powered speaker",
        "value": 162,
        "liq": "normal"
      },
      {
        "id": "m11",
        "name": "Banjo / mandolin",
        "value": 188,
        "liq": "slow"
      }
    ]
  },
  {
    "id": "jewel",
    "label": "Jewelry & watches",
    "ltv": 40,
    "driver": "The name, then the condition of the case and band. A real one is worth many times its metal; a fake is worth nothing.",
    "killer": "Cannot be proven. Run the spotting-fakes card first — lend on the metal or pass.",
    "brand": {
      "on": true,
      "hi": "Rolex / Cartier / Tiffany",
      "mid": "TAG / Seiko / James Avery",
      "lo": "Fashion / no name"
    },
    "complete": {
      "on": true,
      "label": "Box, papers, extra links"
    },
    "items": [
      {
        "id": "j1",
        "name": "Watch — luxury",
        "value": 1800,
        "liq": "slow"
      },
      {
        "id": "j2",
        "name": "Watch — name brand",
        "value": 120,
        "liq": "normal"
      },
      {
        "id": "j3",
        "name": "Designer jewelry piece",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "j4",
        "name": "Engagement / bridal set",
        "value": 400,
        "liq": "slow"
      }
    ]
  },
  {
    "id": "fit",
    "label": "Fitness & sporting",
    "ltv": 25,
    "driver": "Whether it folds and whether it powers up. A treadmill nobody can move is worth what it weighs.",
    "killer": "Broken deck or motor, a subscription bike with a dead account, anything you cannot get through a door.",
    "brand": {
      "on": true,
      "hi": "Peloton / NordicTrack / Rogue",
      "mid": "ProForm / Bowflex / Schwinn / Sole",
      "lo": "Weider / Gold's Gym / no name"
    },
    "complete": {
      "on": true,
      "label": "Safety key, pins, all the plates"
    },
    "items": [
      {
        "id": "f1",
        "name": "Treadmill",
        "value": 300,
        "liq": "slow"
      },
      {
        "id": "f2",
        "name": "Exercise bike / spin bike",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "f3",
        "name": "Elliptical",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "f4",
        "name": "Weight bench",
        "value": 60,
        "liq": "normal"
      },
      {
        "id": "f5",
        "name": "Dumbbells / weight set",
        "value": 70,
        "liq": "fast"
      },
      {
        "id": "f6",
        "name": "Home gym / power rack",
        "value": 200,
        "liq": "slow"
      },
      {
        "id": "f7",
        "name": "Golf clubs — full set",
        "value": 150,
        "liq": "normal"
      }
    ]
  },
  {
    "id": "coll",
    "label": "Cards, coins & collectibles",
    "ltv": 40,
    "driver": "Grade, then the name. Two of the same card can be $8 and $800 — the slab is the difference.",
    "killer": "Cannot be proven, or it is a reprint. Run the fakes card first, and never lend on a raw card at slab money.",
    "brand": {
      "on": true,
      "hi": "PSA / BGS / SGC graded",
      "mid": "Raw, named player or set",
      "lo": "Common / bulk / reprint"
    },
    "complete": {
      "on": true,
      "label": "Slab, case, certificate"
    },
    "items": [
      {
        "id": "c1",
        "name": "Sports card — graded single",
        "value": 60,
        "liq": "slow"
      },
      {
        "id": "c2",
        "name": "Card lot — sports or Pokémon",
        "value": 60,
        "liq": "slow"
      },
      {
        "id": "c3",
        "name": "Comic books — long box",
        "value": 80,
        "liq": "slow"
      },
      {
        "id": "c4",
        "name": "Coin collection — numismatic",
        "value": 150,
        "liq": "slow"
      },
      {
        "id": "c5",
        "name": "Zippo / collectible lighter",
        "value": 20,
        "liq": "slow"
      }
    ]
  },
  {
    "id": "rolling",
    "label": "Trailers & ATVs",
    "ltv": 35,
    "driver": "Title, before you look at anything else. Then condition.",
    "killer": "No title. No deal, at any price. Don't negotiate around it.",
    "brand": {
      "on": false
    },
    "complete": {
      "on": false
    },
    "items": [
      {
        "id": "r1",
        "name": "Utility trailer — 5x8",
        "value": 600,
        "liq": "normal"
      },
      {
        "id": "r2",
        "name": "ATV / four wheeler",
        "value": 1500,
        "liq": "normal"
      }
    ]
  }
];

export const PRICEBOOK = [["Wireless earbuds",60,"elec","fast"],["DSLR / mirrorless camera",200,"elec","slow"],["Headphones — over-ear",50,"elec","fast"],["Game controller",30,"elec","fast"],["Wireless mouse — computer",10,"elec","slow"],["Computer keyboard",15,"elec","slow"],["Band saw — benchtop",160,"tools","slow"],["Audio mixer — PA board",140,"music","slow"],["TIG / stick welder",320,"tools","slow"],["Gun safe",400,"guns","slow"],["Single-shot shotgun",100,"guns","fast"],["SKS rifle",500,"guns","normal"],["AK-pattern rifle",650,"guns","normal"],["Derringer",125,"guns","normal"],["Air rifle / pellet gun",40,"guns","normal"],["Reloading press",100,"guns","slow"],["Black-powder revolver",125,"guns","slow"],["Bayonet / military knife",60,"guns","slow"],["Zero-turn mower",2200,"power","normal"],["Tiller",150,"power","normal"],["Log splitter",600,"power","normal"],["Pole saw",130,"power","fast"],["Hedge trimmer",70,"power","normal"],["Lawn edger",80,"power","normal"],["Water pump — gas",150,"power","normal"],["Inverter generator — 2kW",300,"power","fast"],["Welder/generator combo",800,"power","slow"],["Table saw",200,"tools","normal"],["Miter saw / chop saw",150,"tools","fast"],["Circular saw",50,"tools","fast"],["Reciprocating saw",60,"tools","fast"],["Jigsaw",40,"tools","normal"],["Router",70,"tools","normal"],["Benchtop planer",180,"tools","normal"],["Drill press",150,"tools","slow"],["Bench grinder",45,"tools","normal"],["Shop vac",40,"tools","fast"],["Extension ladder",90,"tools","normal"],["Floor jack",60,"tools","fast"],["Jack stands — pair",25,"tools","fast"],["Socket set — complete",60,"tools","fast"],["Torque wrench",40,"tools","normal"],["Come-along / hand winch",40,"tools","normal"],["Chain hoist",60,"tools","normal"],["Engine hoist",120,"tools","slow"],["Finish nail gun",80,"tools","normal"],["Tile saw",120,"tools","slow"],["Concrete mixer",250,"tools","slow"],["Stick welder",180,"tools","normal"],["Plasma cutter",300,"tools","normal"],["Oxy-acetylene torch set",150,"tools","normal"],["Sewing machine",60,"tools","slow"],["Stand mixer — KitchenAid class",120,"tools","fast"],["Climbing tree stand",90,"hunt","normal"],["Ladder stand",70,"hunt","slow"],["Ground blind",60,"hunt","normal"],["Deer feeder — barrel",60,"hunt","fast"],["Cellular game camera",70,"hunt","fast"],["Duck decoys — dozen",40,"hunt","normal"],["Kayak — sit-on-top",300,"hunt","normal"],["Jon boat — 12ft, no motor",400,"hunt","slow"],["Boat trailer",800,"hunt","slow"],["Cast net",25,"hunt","fast"],["Fish finder",120,"hunt","normal"],["Offshore rod & reel",90,"hunt","normal"],["Fly rod & reel",80,"hunt","slow"],["Hard gun case",25,"hunt","fast"],["Waders",40,"hunt","normal"],["Spotting scope",130,"hunt","normal"],["Red dot sight",70,"hunt","fast"],["Crossbow bolts & broadheads — lot",25,"hunt","fast"],["Soundbar",60,"elec","fast"],["AV receiver",80,"elec","slow"],["Turntable",70,"elec","normal"],["Gaming desktop PC",550,"elec","normal"],["Monitor — 27in",80,"elec","fast"],["Camera drone",300,"elec","normal"],["Gimbal / pocket camera",250,"elec","normal"],["Gaming laptop",844,"elec","normal"],["Video game — sports title",13,"elec","fast"],["Video game — Nintendo title",50,"elec","fast"],["GoPro / action camera",90,"elec","fast"],["Smartwatch — Apple / Galaxy",120,"elec","fast"],["VR headset",180,"elec","normal"],["Handheld game console",170,"elec","fast"],["Video game — current title",25,"elec","fast"],["Projector",120,"elec","normal"],["Two-way radios — pair",40,"elec","normal"],["Wristwatch — quartz, name brand",60,"jewel","slow"],["DJ controller",120,"elec","slow"],["Bass guitar",120,"music","slow"],["Keyboard — 61 key",90,"music","normal"],["Digital piano — 88 key",350,"music","slow"],["Banjo",120,"music","slow"],["Mandolin",90,"music","slow"],["Fiddle / violin",100,"music","slow"],["Full drum set",250,"music","slow"],["Vocal mic — SM58 class",60,"music","normal"],["Powered PA speaker",150,"music","normal"],["Guitar pedal",50,"music","normal"],["Trumpet",180,"music","slow"],["Alto saxophone",400,"music","slow"],["Golf cart",4000,"rolling","normal"],["Dirt bike",1500,"rolling","normal"],["Go-kart",400,"rolling","slow"],["Lawn / dump trailer cart",120,"rolling","fast"],["Enclosed trailer — 6x12",2800,"rolling","slow"],["UTV / side-by-side",6000,"rolling","normal"],["Jet ski with trailer",3500,"rolling","slow"],["Truck toolbox",90,"rolling","fast"],["ATV winch",60,"rolling","normal"],["Truck rims & tires — set",300,"rolling","normal"],["Bicycle — adult",60,"rolling","normal"],["E-bike",600,"rolling","normal"],["Gas grill",90,"appl","normal"],["Charcoal grill / kettle",40,"appl","normal"],["Pellet grill / smoker",275,"appl","normal"],["Offset smoker",150,"appl","slow"],["Flat-top griddle — Blackstone class",120,"appl","fast"],["Propane tank — 20lb, full",20,"appl","fast"],["Camp stove",30,"hunt","normal"],["Tent — 4 to 6 person",40,"hunt","normal"],["Sleeping bag",20,"hunt","normal"],["Hard cooler — Yeti class",200,"hunt","fast"],["Soft cooler / tote",35,"hunt","normal"],["Camp chairs — pair",20,"hunt","normal"],["Air fryer",35,"appl","fast"],["Pressure cooker — Instant Pot class",35,"appl","normal"],["Blender",30,"appl","normal"],["Coffee maker",25,"appl","normal"],["Space heater",25,"appl","normal"],["Box fan / tower fan",15,"appl","normal"],["Dehumidifier",80,"appl","normal"],["Portable air conditioner",120,"appl","normal"],["Dishwasher",75,"appl","slow"],["Garbage disposal",25,"appl","slow"],["Recliner",80,"appl","slow"],["Sofa / couch",120,"appl","slow"],["Dresser / chest of drawers",70,"appl","slow"],["Dining table & chairs",120,"appl","slow"],["TV stand / entertainment center",40,"appl","slow"],["Gun cabinet — wood",150,"guns","slow"],["Post hole digger — gas",140,"power","slow"],["Fence charger",60,"power","normal"],["Sprayer tank — 25 to 55 gal",120,"power","slow"],["Earth auger — one man",180,"power","normal"],["Livestock water trough",40,"power","slow"],["Chicken coop",120,"power","slow"],["Paint sprayer — airless",180,"tools","normal"],["Laser level",90,"tools","normal"],["OBD scan tool",50,"tools","fast"],["Scaffolding — section",80,"tools","slow"],["Wheelbarrow",35,"tools","normal"],["Mechanic's creeper",20,"tools","fast"],["Drywall lift",120,"tools","slow"],["Battery charger / jump box",40,"tools","fast"],["Transfer pump — gas",90,"power","normal"],["Grease gun",25,"tools","normal"],["Clarinet",80,"music","slow"],["Flute",80,"music","slow"],["Trombone",150,"music","slow"],["French horn",300,"music","slow"],["Cello",300,"music","slow"],["Ukulele",40,"music","normal"],["Bowling ball",20,"fit","slow"],["Skateboard",40,"fit","normal"],["Surfboard",150,"fit","slow"],["Paddle board — SUP",250,"fit","normal"],["Life jackets — set",30,"hunt","normal"],["Ring / smart doorbell",40,"elec","normal"],["Dash camera",40,"elec","normal"],["Security camera system",120,"elec","normal"],["Wifi router / modem",30,"elec","normal"],["Printer — all in one",40,"elec","slow"],["Record player / turntable set",70,"elec","normal"],["Karaoke machine",50,"elec","slow"],["E-reader — Kindle class",40,"elec","normal"],["Power wheels / ride-on toy",60,"rolling","normal"],["Wet tile saw",100,"tools","slow"],["Scooter / moped",400,"rolling","normal"],["Pop-up camper",1800,"rolling","slow"],["Boat anchor & rode",30,"hunt","normal"]];

export const ITEM_SYN = {
  "g1": "pump shotgun scattergun gun firearm",
  "g2": "semi auto semiauto autoloader shotgun gun firearm",
  "g3": "bolt rifle deer rifle hunting rifle gun firearm",
  "g4": "lever action rifle 30-30 3030 cowboy gun firearm",
  "g5": "ar ar15 m4 carbine black rifle msr gun firearm",
  "g6": "22 rimfire 22lr squirrel rifle gun firearm",
  "g7": "pistol handgun semi auto sidearm carry gun firearm",
  "g8": "revolver wheelgun six shooter handgun gun firearm",
  "g9": "muzzleloader muzzle loader black powder blackpowder inline gun firearm",
  "g10": "semi auto semiauto autoloading rifle woodsmaster 7400 750 742 four bar browning mini-14 mini14 mini-30 sks m1a garand hunting rifle gun firearm",
  "p1": "chainsaw chain saw",
  "p2": "string trimmer weed eater weedeater weed wacker weedwacker whacker",
  "p3": "backpack blower leaf blower",
  "p4": "push mower lawn mower lawnmower",
  "p5": "riding mower rider lawn tractor riding lawnmower",
  "p6": "pressure washer power washer",
  "p7": "generator genny",
  "t1": "cordless drill driver impact driver kit",
  "t2": "impact wrench impact gun",
  "t3": "angle grinder cut off",
  "t4": "pancake air compressor",
  "t5": "air compressor upright shop compressor",
  "t6": "mig welder wire feed flux core",
  "t7": "rolling tool box toolbox tool chest roll cabinet",
  "t8": "framing nailer nail gun",
  "h1": "rifle scope optic",
  "h2": "binoculars binos",
  "h3": "rangefinder range finder",
  "h4": "trail camera trail cam game camera deer camera",
  "h5": "compound bow archery",
  "h6": "crossbow cross bow",
  "h7": "rod reel combo fishing pole fishing rod",
  "h8": "trolling motor",
  "h9": "outboard boat motor",
  "e1": "tv television smart flat screen",
  "e2": "laptop notebook computer chromebook",
  "e3": "tablet",
  "e4": "smartphone phone cell cellphone android",
  "e5": "game console gaming playstation 5 ps5 xbox series x xbox series s switch oled",
  "e5a": "ps4 playstation 4 xbox one xbox one s xbox one x wii u wiiu last gen previous gen",
  "e5b": "ps3 playstation 3 xbox 360 xbox360 nintendo wii",
  "e5c": "n64 nintendo 64 super nintendo snes nes famicom sega genesis mega drive sega saturn dreamcast gamecube game cube ps2 playstation 2 ps1 psx playstation 1 psone original xbox retro console vintage console neo geo aes turbografx turbo grafx tg16 pc engine colecovision coleco intellivision intv atari 2600 7800 5200 woody vader sixer",
  "e5d": "game boy gameboy game boy color gbc game boy advance gba sp nintendo ds ds lite dsi psp playstation portable game gear handheld retro",
  "e6": "bluetooth speaker smart speaker voice assistant alexa echo dot echo show google home nest mini nest hub homepod sonos jbl bose soundlink flip charge",
  "e7": "car audio amp sub subwoofer",
  "j1": "rolex omega cartier submariner datejust daytona seamaster speedmaster tudor breitling luxury watch wristwatch",
  "j2": "seiko citizen tissot tag heuer movado bulova fossil timex invicta watch watches wristwatch chronograph dive quartz automatic eco-drive ecodrive kinetic",
  "j3": "tiffany david yurman pandora james avery van cleef bulgari designer jewelry necklace bracelet cuff pendant earrings ring charm",
  "j4": "diamond engagement bridal wedding solitaire halo gia certified stone ring",
  "a1": "range oven stove cooktop cook top electric range gas range appliance kitchen",
  "a2": "refrigerator fridge icebox freezer side by side french door appliance kitchen",
  "a3": "washer washing machine clothes washer front load top load appliance laundry",
  "a4": "dryer clothes dryer gas dryer electric dryer appliance laundry",
  "a5": "washer dryer pair set matching laundry pair appliance laundry",
  "a6": "chest freezer deep freeze deep freezer upright freezer appliance",
  "a7": "window air conditioner ac unit window unit window ac air conditioner appliance",
  "a8": "microwave over the range countertop appliance kitchen",
  "a9": "sewing machine serger singer brother embroidery machine",
  "a10": "vacuum cleaner vac shop vac upright vacuum dyson bissell hoover",
  "f1": "treadmill running machine walking pad",
  "f2": "exercise bike spin bike stationary bike peloton recumbent",
  "f3": "elliptical cross trainer",
  "f4": "weight bench workout bench incline bench press bench",
  "f5": "dumbbells dumbells weights weight set barbell plates kettlebell free weights",
  "f6": "home gym power rack squat rack smith machine cage universal",
  "f7": "golf clubs golf set irons driver putter callaway taylormade ping",
  "c1": "sports card graded card slab psa bgs sgc rookie baseball football basketball topps bowman panini",
  "c2": "card lot pokemon pokémon cards magic gathering yugioh trading cards collection binder",
  "c3": "comic books comics long box marvel dc golden age silver age cgc",
  "c4": "coin collection numismatic morgan peace wheat penny proof set mint set silver dollar bullion",
  "c5": "zippo lighter collectible lighter ronson dupont",
  "m1": "acoustic guitar",
  "m2": "electric guitar",
  "m3": "amplifier guitar amp",
  "m4": "bass guitar bass four string precision jazz p-bass",
  "m5": "keyboard digital piano synth synthesizer electric piano stage piano casio keyboard",
  "m6": "drum kit drums drum set snare kick cymbal cymbals electronic drums edrums",
  "m7": "saxophone sax alto sax tenor sax soprano sax baritone sax",
  "m8": "band instrument clarinet flute trumpet cornet trombone school band marching band",
  "m9": "violin fiddle viola",
  "m10": "pa speaker powered speaker monitor speaker dj speaker sound system subwoofer",
  "m11": "banjo mandolin resonator open back bluegrass",
  "r1": "utility trailer",
  "r2": "atv four wheeler 4 wheeler fourwheeler quad"
};

export const BOOK_SYN = {
  "Reciprocating saw": "sawzall saws all recip saw",
  "Scooter / moped": "scooter moped vespa 50cc ruckus",
  "Pop-up camper": "camper pop up popup travel trailer rv teardrop",
  "Boat anchor & rode": "anchor rode boat anchor",
  "Flat-top griddle — Blackstone class": "blackstone griddle flat top flattop grill",
  "Pellet grill / smoker": "traeger pit boss pellet smoker bbq barbeque barbecue",
  "Offset smoker": "smoker bbq barbeque barbecue stick burner",
  "Gas grill": "bbq barbeque barbecue propane grill weber char broil",
  "Charcoal grill / kettle": "weber kettle charcoal bbq barbeque barbecue",
  "Propane tank — 20lb, full": "propane tank bottle lp gas",
  "Hard cooler — Yeti class": "yeti cooler rtic igloo coleman ice chest",
  "Soft cooler / tote": "soft cooler bag tote",
  "Pressure cooker — Instant Pot class": "instant pot instapot pressure cooker crock pot crockpot slow cooker ninja foodi",
  "Air fryer": "airfryer ninja air fryer",
  "Box fan / tower fan": "box fan tower fan pedestal fan floor fan",
  "TV stand / entertainment center": "tv stand entertainment center media console",
  "Dining table & chairs": "dining table kitchen table dinette table and chairs",
  "Dresser / chest of drawers": "dresser chest of drawers bureau armoire",
  "Sofa / couch": "sofa couch loveseat sectional futon",
  "Recliner": "recliner lazy boy lazyboy la-z-boy armchair easy chair",
  "Gun cabinet — wood": "gun cabinet gun case wood cabinet rack",
  "Post hole digger — gas": "post hole digger posthole auger fence post",
  "Earth auger — one man": "auger earth drill ice auger",
  "Sprayer tank — 25 to 55 gal": "sprayer tank boom sprayer atv sprayer spot sprayer",
  "Fence charger": "fence charger electric fence fencer energizer",
  "Livestock water trough": "trough stock tank water tank cattle",
  "Chicken coop": "chicken coop hen house rabbit hutch",
  "Paint sprayer — airless": "paint sprayer airless graco wagner titan",
  "OBD scan tool": "obd obd2 scanner scan tool code reader diagnostic autel",
  "Mechanic's creeper": "creeper mechanic crawler",
  "Battery charger / jump box": "battery charger jump box jump starter booster trickle charger",
  "Transfer pump — gas": "transfer pump water pump trash pump utility pump",
  "Grease gun": "grease gun lube gun",
  "Wet tile saw": "wet saw tile saw wet tile",
  "Drywall lift": "drywall lift panel lift sheetrock",
  "Scaffolding — section": "scaffolding scaffold baker frame",
  "Laser level": "laser level rotary laser self leveling",
  "Ring / smart doorbell": "ring doorbell smart doorbell video doorbell nest hello blink",
  "Dash camera": "dash cam dashcam backup camera reverse camera",
  "Security camera system": "security camera nvr dvr surveillance cctv blink arlo wyze",
  "Wifi router / modem": "wifi router modem netgear eero orbi mesh internet",
  "Printer — all in one": "printer all in one scanner copier inkjet laser hp epson brother canon",
  "Record player / turntable set": "record player turntable vinyl victrola crosley",
  "Karaoke machine": "karaoke singing machine",
  "E-reader — Kindle class": "kindle ereader e reader nook paperwhite",
  "Power wheels / ride-on toy": "power wheels ride on toy kids electric car battery car",
  "Bowling ball": "bowling ball",
  "Paddle board — SUP": "paddle board paddleboard sup stand up paddle",
  "Life jackets — set": "life jacket life vest pfd float coat",
  "Camp chairs — pair": "camp chair folding chair lawn chair",
  "Tent — 4 to 6 person": "tent camping tent pop up tent canopy",
  "Sleeping bag": "sleeping bag bedroll",
  "Camp stove": "camp stove coleman stove propane stove backpacking stove",
  "Dishwasher": "dishwasher",
  "Garbage disposal": "garbage disposal insinkerator disposer",
  "Portable air conditioner": "portable ac portable air conditioner rolling ac",
  "Dehumidifier": "dehumidifier",
  "Space heater": "space heater electric heater kerosene heater mr heater",
  "Ukulele": "ukulele uke",
  "Cello": "cello",
  "French horn": "french horn",
  "Trombone": "trombone",
  "Clarinet": "clarinet",
  "Flute": "flute piccolo",
  "Surfboard": "surfboard surf board",
  "Skateboard": "skateboard skate board longboard",
  "Wireless earbuds": "airpods air pods earbuds buds earphones galaxy buds",
  "Wireless mouse — computer": "mouse mice trackball logitech computer",
  "Computer keyboard": "keyboard mechanical keys logitech",
  "DSLR / mirrorless camera": "dslr slr mirrorless canon nikon sony rebel eos t6 t7 d3500 alpha",
  "Band saw — benchtop": "bandsaw band saw",
  "Audio mixer — PA board": "mixer mixing board soundboard sound board zed behringer yamaha mackie",
  "TIG / stick welder": "tig stick arc welder weldpro everlast",
  "Zero-turn mower": "zero turn zturn ztr",
  "Golf cart": "golf cart",
  "Kayak — sit-on-top": "kayak yak",
  "Jon boat — 12ft, no motor": "jon boat johnboat",
  "UTV / side-by-side": "utv side by side sxs",
  "Dirt bike": "motorcycle",
  "E-bike": "ebike electric bike",
  "Camera drone": "drone",
  "Gaming laptop": "gaming laptop rgb omen nitro legion katana alienware predator tuf rog zephyrus blade raider stealth",
  "Video game — sports title": "madden nba 2k fifa fc college football nhl mlb the show ufc sports game",
  "Video game — Nintendo title": "mario zelda pokemon smash splatoon animal crossing kirby metroid donkey kong nintendo game",
  "Gimbal / pocket camera": "osmo gimbal pocket camera ronin stabilizer action cam",
  "Smartwatch — Apple / Galaxy": "smartwatch smart watch apple watch galaxy watch fitbit",
  "Handheld game console": "handheld",
  "Gaming desktop PC": "desktop pc computer tower",
  "Air rifle / pellet gun": "bb gun pellet air rifle",
  "AK-pattern rifle": "ak ak47 ak-47",
  "Deer feeder — barrel": "feeder",
  "Cellular game camera": "cellular trail cam cell cam",
  "Fish finder": "depth finder sonar",
  "Stand mixer — KitchenAid class": "kitchenaid mixer kitchen aid mixer kitchen aid stand mixer",
  "Log splitter": "wood splitter",
  "Truck rims & tires — set": "wheels rims tires",
  "Two-way radios — pair": "walkie talkie radios",
  "Wristwatch — quartz, name brand": "watch wristwatch",
  "Inverter generator — 2kW": "inverter generator genny",
  "Gun safe": "safe",
  "Climbing tree stand": "treestand tree stand climber",
  "Ladder stand": "treestand tree stand",
  "Monitor — 27in": "monitor",
  "Extension ladder": "ladder",
  "Jack stands — pair": "jackstands"
};

export const EBAY_CANNOT_ITEM = {
  "e1": "A television does not ship, so eBay has almost no used ones sold — 19 models were tried and one came back priceable. What is listed is remotes, stands and boards. Price it off Facebook Marketplace locally, your own sales and the shelf record.",
  "p4": "A mower does not ship, so eBay lists deck belts and spindles rather than machines. Price it off your own sales and the shelf record.",
  "p5": "A mower does not ship, so eBay lists deck belts and spindles rather than machines. Price it off your own sales and the shelf record.",
  "h9": "An outboard does not ship, so eBay lists props, carbs and cowlings — none of twelve motors came back priceable. Price it off local listings and your own sales.",
  "t5": "A 60-gallon compressor is freight, so eBay lists pumps, motors and pressure switches rather than machines. Price it locally.",
  "a2": "A fridge does not ship, so eBay lists shelves, handles and ice makers. Price it locally and off the shelf record.",
  "a3": "A washer does not ship, so eBay lists lids, pumps and control boards. Price it locally.",
  "a4": "A dryer does not ship, so eBay lists heating elements, belts and timers. Price it locally.",
  "a6": "A chest freezer does not ship, so eBay lists lids and thermostats. Price it locally.",
  "a7": "A window unit does not ship, so eBay lists filters, remotes and control boards. Price it locally.",
  "f1": "A treadmill does not ship, so eBay lists belts, motors and consoles — and they really do sell, which is why the number looks plausible and is wrong. Price it locally.",
  "f2": "An exercise bike does not ship, so eBay lists seats, pedals, consoles and resistance motors. Price it locally.",
  "f3": "An elliptical does not ship, so eBay lists pedals, consoles and resistance motors. Price it locally.",
  "f5": "Dumbbells and weight sets mostly do not ship, so eBay lists single plates, broken handles and empty boxes. Price it locally.",
  "f4": "A weight bench does not ship for less than it is worth, so eBay lists pads and pins. Price it locally.",
  "f6": "A rack does not ship, so eBay lists J-cups, pins and attachments. Price it locally.",
  "t6": "A welder is heavy, so eBay lists guns, tips, liners and regulators — one of ten machines came back priceable. Price it locally.",
  "t7": "A rolling tool box does not ship, so eBay lists drawer slides, latches and liners. Price it locally.",
  "p6": "A pressure washer mostly does not ship, so eBay lists wands, hoses, pumps and nozzles. Price it locally.",
  "j3": "Designer jewellery came back with nothing usable across five makers — the names are too broad and the pieces too varied for a search to mean anything. Price it by metal weight and stone, and check the maker's own resale pages.",
  "p1": "A saw is cheap to buy new and expensive to ship, so eBay lists bars, chains, carburettors and recoil starters — 32 models came back, not one of them on a real sale. Price it off the shelf record and what the dealers in town are asking.",
  "p2": "A trimmer does not ship, so eBay lists heads, spools, shafts and carburettors. One of seven models came back priceable. Price it locally.",
  "p3": "A backpack blower does not ship, so eBay lists tubes, elbows, straps and carburettors — twelve models, not one clean row. Price it locally.",
  "p7": "A generator search cannot tell a machine from a carburettor — 14 models tried, one came back on a real sale, and a Honda EU2200i spanned $20 to $700 inside a single search. Price it off Facebook Marketplace locally, your own sales and the shelf record."
};

export const EBAY_CANNOT = {
  "guns": "eBay does not sell firearms, so a search for one comes back as parts. TrueGunValue used sold averages, GunBroker completed auctions and GunWatcher sold prices are the real comp.",
  "rolling": "Nobody ships a quad, a side-by-side or a golf cart, so eBay only ever lists their parts. Price it off your own sales and what the dealers near you are asking."
};

/* Outright buy rates Jace approved. Electronics stay 30% at the aisle,
   with the item exceptions that were set after phones and TVs were
   being priced as the same thing. */
export const BUY_DEFAULT = {"guns":55,"hunt":45,"jewel":45,"power":35,"tools":40,"music":40,"rolling":40,"elec":30,"appl":35,"fit":28,"coll":40};
export const BUY_ITEM = {"e1":45,"e2":40,"e3":30,"e4":30,"e5":45};

export const COND = {
  like:  { id: "like",  label: "Like New",      hint: "Barely used",     mult: 1.12 },
  good:  { id: "good",  label: "Good",          hint: "Normal wear",     mult: 1 },
  fair:  { id: "fair",  label: "Fair",          hint: "Heavy wear",      mult: 0.75 },
  rough: { id: "rough", label: "Rough / Parts", hint: "Needs work",      mult: 0.45 }
};

export const COMPLETE = {
  complete:  { id: "complete",  label: "Complete",             hint: "Everything that belongs with it", mult: 1 },
  missing:   { id: "missing",   label: "Missing accessories",  hint: "Battery, charger, case, or similar", mult: 0.7 },
  untested:  { id: "untested",  label: "Untested / Needs work", hint: "Don't assume it runs",          mult: 0.55 }
};

export const LIQ_ADJ = { fast: 0, normal: -5, slow: -13 };

export const GOLD_PURITY = {
  "10K": 0.4167, "14K": 0.5833, "18K": 0.75, "22K": 0.9167, "24K": 0.999,
  ".925": 0.925, ".999": 0.999
};

export const CATALOG_AT_GOOD = 0.8;
export const BUY_FLOOR_DEF = 10;
export const BUY_MULT_DEF = 2;
export const PAWN_CAP = 25;
export const PAWN_PCT_DEF = 25;
export const MELT_PCT_DEF = 72;
export const TROY_OZ_G = 31.1035;
export const DWT_G = 1.55517384;

export function catById(id) {
  return CATALOG.find((c) => c.id === id) || CATALOG[0];
}

export function itemById(id) {
  for (const c of CATALOG) {
    const it = c.items.find((i) => i.id === id);
    if (it) return { cat: c, item: it };
  }
  return null;
}

export function catForRef(ref) {
  const hit = itemById(ref);
  if (hit) return hit.cat;
  const book = PRICEBOOK.find((e) => e[0] === ref);
  if (book) return catById(book[2]);
  /* prices.json sometimes stores "p7|Inverter generator — 2kW" */
  const head = String(ref || "").split("|")[0];
  const hit2 = itemById(head);
  if (hit2) return hit2.cat;
  const book2 = PRICEBOOK.find((e) => e[0] === head);
  if (book2) return catById(book2[2]);
  return catById("tools");
}

/* The Firearms aisle also holds a safe, a reloader, a bayonet and a pellet
   gun. Those are not firearms, and a GunBroker search for them is the wrong
   page. */
const NOT_A_FIREARM = /\b(gun safe|reloading press|bayonet|military knife|air rifle|pellet gun)\b/i;

export function isFirearm(sel) {
  if (!sel || sel.catId !== "guns") return false;
  return !NOT_A_FIREARM.test(String(sel.name || ""));
}

export function ebayBlindReason(catId, itemId, name) {
  if (isFirearm({ catId, name })) return EBAY_CANNOT.guns;
  if (catId === "guns" && NOT_A_FIREARM.test(String(name || ""))) {
    if (/\bgun safe\b/i.test(name || "")) {
      return "A gun safe does not ship, so eBay lists shelves and lock parts rather than safes. Price it locally and off the shelf record.";
    }
    return "";
  }
  if (EBAY_CANNOT[catId]) return EBAY_CANNOT[catId];
  if (itemId && EBAY_CANNOT_ITEM[itemId]) return EBAY_CANNOT_ITEM[itemId];
  const n = String(name || "");
  if (/\b(shotgun|rifle|pistol|revolver|muzzleloader|firearm)\b/i.test(n) && catId === "guns")
    return EBAY_CANNOT.guns;
  return "";
}
