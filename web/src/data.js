// Static game data: countries, routes, road types, buses, horns, weather.

export const ROAD_TYPES = {
  expressway: { name: 'Expressway', icon: '🛣️', lanes: 2, median: 3, shoulder: 1.2, limit: 100, grip: 1.0, bump: 0.02, surface: 'asphalt', rails: 'both', biome: 'plains', len: 5200, desc: '2+2 lanes, median barrier, toll plaza, speed cameras' },
  highway:    { name: 'Highway',    icon: '🚌', lanes: 1, median: 0, shoulder: 1.5, limit: 80,  grip: 0.95, bump: 0.05, surface: 'asphalt', rails: 'none', biome: 'plains', len: 4600, desc: 'Two-way traffic, overtaking, dhabas, toll' },
  city:       { name: 'City',       icon: '🏙️', lanes: 2, median: 0.6, shoulder: 0.5, limit: 50,  grip: 0.95, bump: 0.04, surface: 'asphalt', rails: 'kerb', biome: 'city', len: 3600, desc: 'Dense traffic, autos, many stops, 90° junction turns' },
  village:    { name: 'Village Dirt', icon: '🌾', lanes: 1, median: 0, shoulder: 0.8, limit: 40, grip: 0.7, bump: 0.35, surface: 'dirt', rails: 'none', biome: 'village', len: 3400, desc: 'Narrow dirt track, potholes, speed breakers, cattle' },
  desert:     { name: 'Desert',     icon: '🏜️', lanes: 1, median: 0, shoulder: 1.0, limit: 80, grip: 0.8, bump: 0.08, surface: 'desertAsphalt', rails: 'none', biome: 'desert', len: 5000, desc: 'Long straights, sand drifts, dunes, camels' },
  ghat:       { name: 'Mountain Ghat', icon: '⛰️', lanes: 1, median: 0, shoulder: 0.6, limit: 40, grip: 0.9, bump: 0.06, surface: 'asphalt', rails: 'drop', biome: 'mountain', len: 4200, desc: 'Hairpin bends, steep climbs, cliff drops, guard rails' },
  coastal:    { name: 'Coastal',    icon: '🌴', lanes: 1, median: 0, shoulder: 1.2, limit: 60, grip: 0.92, bump: 0.05, surface: 'asphalt', rails: 'sea', biome: 'coastal', len: 4400, desc: 'Sea views, palm trees, gentle curves' },
  snow:       { name: 'Snow Pass',  icon: '❄️', lanes: 1, median: 0, shoulder: 0.5, limit: 35, grip: 0.45, bump: 0.12, surface: 'snow', rails: 'drop', biome: 'snow', len: 3800, desc: 'Icy grip, high altitude, pine forest' },
};

export const COUNTRIES = {
  india: {
    name: 'India', flag: '🇮🇳', side: 'left', cur: '₹', rate: 1, cattle: true, autos: true, truckArt: true,
    routes: [
      { id: 'in-mum-pun', from: 'Mumbai', to: 'Pune', road: 'expressway', stops: ['Mumbai Central', 'Panvel', 'Khalapur', 'Lonavala', 'Talegaon', 'Pune Swargate'] },
      { id: 'in-del-agr', from: 'Delhi', to: 'Agra', road: 'highway', stops: ['Delhi ISBT', 'Faridabad', 'Palwal', 'Mathura', 'Agra Fort'] },
      { id: 'in-blr-mys', from: 'Bengaluru', to: 'Mysuru', road: 'highway', stops: ['Bengaluru Majestic', 'Ramanagara', 'Channapatna', 'Mandya', 'Mysuru'] },
      { id: 'in-hyd', from: 'Hyderabad', to: 'Secunderabad', road: 'city', stops: ['Charminar', 'Koti', 'Abids', 'Tank Bund', 'Paradise', 'Secunderabad Stn'] },
      { id: 'in-che-pdy', from: 'Chennai', to: 'Puducherry', road: 'coastal', stops: ['Chennai Koyambedu', 'Kovalam', 'Mahabalipuram', 'Marakkanam', 'Puducherry'] },
      { id: 'in-jai-jsm', from: 'Jaipur', to: 'Jaisalmer', road: 'desert', stops: ['Jaipur Sindhi Camp', 'Ajmer', 'Jodhpur', 'Pokhran', 'Jaisalmer Fort'] },
      { id: 'in-koc-mun', from: 'Kochi', to: 'Munnar', road: 'ghat', stops: ['Kochi Vyttila', 'Kothamangalam', 'Neriamangalam', 'Adimali', 'Munnar'] },
      { id: 'in-man-leh', from: 'Manali', to: 'Leh', road: 'snow', stops: ['Manali', 'Rohtang', 'Keylong', 'Sarchu', 'Leh'] },
      { id: 'in-vns-vil', from: 'Varanasi', to: 'Ramnagar Gaon', road: 'village', stops: ['Varanasi Cantt', 'Sarnath Mod', 'Chaubepur', 'Kaithi', 'Ramnagar Gaon'] },
      { id: 'in-vjw-gnt', from: 'Vijayawada', to: 'Guntur', road: 'highway', stops: ['Vijayawada PNBS', 'Tadepalli', 'Mangalagiri', 'Nambur', 'Guntur'] },
    ],
  },
  indonesia: {
    name: 'Indonesia', flag: '🇮🇩', side: 'left', cur: 'Rp', rate: 190, cattle: false, autos: false,
    routes: [
      { id: 'id-jkt-bdg', from: 'Jakarta', to: 'Bandung', road: 'expressway', stops: ['Jakarta Kp. Rambutan', 'Cikarang', 'Purwakarta', 'Padalarang', 'Bandung Leuwipanjang'] },
      { id: 'id-sby-mlg', from: 'Surabaya', to: 'Malang', road: 'ghat', stops: ['Surabaya Bungurasih', 'Sidoarjo', 'Pandaan', 'Lawang', 'Malang Arjosari'] },
      { id: 'id-bali', from: 'Denpasar', to: 'Kuta', road: 'coastal', stops: ['Denpasar Ubung', 'Sanur', 'Nusa Dua', 'Jimbaran', 'Kuta'] },
    ],
  },
  turkey: {
    name: 'Turkey', flag: '🇹🇷', side: 'right', cur: '₺', rate: 0.39, cattle: false, autos: false,
    routes: [
      { id: 'tr-ist-brs', from: 'Istanbul', to: 'Bursa', road: 'expressway', stops: ['Istanbul Esenler', 'Gebze', 'Osmangazi Köprüsü', 'Orhangazi', 'Bursa Terminal'] },
      { id: 'tr-ant-kon', from: 'Antalya', to: 'Konya', road: 'ghat', stops: ['Antalya Otogar', 'Akseki', 'Seydişehir', 'Çumra', 'Konya Otogar'] },
      { id: 'tr-erz', from: 'Erzurum', to: 'Kars', road: 'snow', stops: ['Erzurum', 'Pasinler', 'Horasan', 'Sarıkamış', 'Kars'] },
    ],
  },
  usa: {
    name: 'USA', flag: '🇺🇸', side: 'right', cur: '$', rate: 0.012, cattle: false, autos: false,
    routes: [
      { id: 'us-lv-dv', from: 'Las Vegas', to: 'Death Valley', road: 'desert', stops: ['Las Vegas Strip', 'Pahrump', 'Shoshone', 'Furnace Creek'] },
      { id: 'us-den-asp', from: 'Denver', to: 'Aspen', road: 'snow', stops: ['Denver Union Stn', 'Idaho Springs', 'Leadville', 'Twin Lakes', 'Aspen'] },
      { id: 'us-sf-mon', from: 'San Francisco', to: 'Monterey', road: 'coastal', stops: ['San Francisco', 'Pacifica', 'Half Moon Bay', 'Santa Cruz', 'Monterey'] },
    ],
  },
  germany: {
    name: 'Germany', flag: '🇩🇪', side: 'right', cur: '€', rate: 0.011, cattle: false, autos: false,
    routes: [
      { id: 'de-muc-sal', from: 'Munich', to: 'Salzburg', road: 'expressway', stops: ['München ZOB', 'Holzkirchen', 'Rosenheim', 'Chiemsee', 'Salzburg'] },
      { id: 'de-ber', from: 'Berlin Mitte', to: 'Kreuzberg', road: 'city', stops: ['Alexanderplatz', 'Unter den Linden', 'Potsdamer Platz', 'Checkpoint Charlie', 'Kreuzberg'] },
    ],
  },
  uae: {
    name: 'UAE', flag: '🇦🇪', side: 'right', cur: 'AED', rate: 0.044, cattle: false, autos: false,
    routes: [
      { id: 'ae-dxb-auh', from: 'Dubai', to: 'Abu Dhabi', road: 'expressway', stops: ['Dubai Al Ghubaiba', 'Jebel Ali', 'Ghantoot', 'Al Shahama', 'Abu Dhabi Central'] },
      { id: 'ae-dxb-hat', from: 'Dubai', to: 'Hatta', road: 'desert', stops: ['Dubai Union', 'Al Lisaili', 'Madam', 'Hatta'] },
    ],
  },
};

export const BUSES = [
  { id: 'city', name: 'City Ordinary', price: 0, seats: 40, top: 70, accel: 1.15, mass: 11000, len: 11, wid: 2.5, hei: 3.1, grip: 1.0, comfort: 0.8, fare: 1.0, decks: 1, body: '#c0392b', stripe: '#f1c40f', roof: '#ecf0f1' },
  { id: 'mini', name: 'Mini Bus', price: 60000, seats: 22, top: 85, accel: 1.5, mass: 6000, len: 7.6, wid: 2.3, hei: 2.9, grip: 1.05, comfort: 0.9, fare: 1.1, decks: 1, body: '#2980b9', stripe: '#ecf0f1', roof: '#ecf0f1' },
  { id: 'express', name: 'Express Coach', price: 150000, seats: 45, top: 100, accel: 1.25, mass: 12500, len: 12, wid: 2.55, hei: 3.4, grip: 1.0, comfort: 1.0, fare: 1.35, decks: 1, body: '#ecf0f1', stripe: '#16a085', roof: '#bdc3c7' },
  { id: 'sleeper', name: 'Sleeper Coach', price: 260000, seats: 30, top: 95, accel: 1.1, mass: 14000, len: 12.5, wid: 2.6, hei: 3.7, grip: 0.98, comfort: 1.15, fare: 2.1, decks: 1, body: '#8e44ad', stripe: '#f39c12', roof: '#ecf0f1' },
  { id: 'luxury', name: 'Luxury Multi-axle', price: 420000, seats: 49, top: 115, accel: 1.35, mass: 15500, len: 13.7, wid: 2.6, hei: 3.6, grip: 1.08, comfort: 1.3, fare: 2.0, decks: 1, body: '#1c2833', stripe: '#d35400', roof: '#2c3e50' },
  { id: 'dd', name: 'Double Decker', price: 330000, seats: 70, top: 65, accel: 1.0, mass: 16000, len: 11.2, wid: 2.55, hei: 4.4, grip: 0.92, comfort: 0.95, fare: 1.2, decks: 2, body: '#c0392b', stripe: '#ecf0f1', roof: '#c0392b' },
];

export const HORNS = [
  { id: 'std', name: 'Standard' },
  { id: 'air', name: 'Air Horn' },
  { id: 'musical', name: 'Musical (Desi)' },
  { id: 'melody', name: 'Melody Toot' },
];

export const WEATHERS = {
  clear: { name: 'Clear', icon: '☀️', grip: 1.0, fog: 1.0 },
  rain: { name: 'Rain', icon: '🌧️', grip: 0.75, fog: 0.6 },
  fog: { name: 'Fog', icon: '🌫️', grip: 0.95, fog: 0.22 },
  snow: { name: 'Snowfall', icon: '🌨️', grip: 0.6, fog: 0.45 },
};

export const TIMES = {
  day: { name: 'Day', icon: '🌞', hour: 11 },
  dusk: { name: 'Dusk', icon: '🌇', hour: 18.3 },
  night: { name: 'Night', icon: '🌙', hour: 22 },
};

export const VIEWS = ['cockpit', 'chase', 'far', 'top', 'cinematic', 'passenger', 'bumper'];
export const VIEW_NAMES = { cockpit: 'Driver', chase: 'Chase', far: 'Far Chase', top: 'Top Down', cinematic: 'Cinematic', passenger: 'Passenger', bumper: 'Bumper' };

export const DRIVER_COST = 25000;
export const START_MONEY = 40000;
