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

// Routes: stops with cumulative road distance in km (approximate real-world distances).
const R = (id, road, list) => ({ id, road, from: list[0][0].replace(/ (ISBT|Central|Majestic|PNBS|Cantt|MGBS|Koyambedu|Vyttila|Sindhi Camp|Swargate|Stn|Station)$/, ''), to: list[list.length - 1][0].replace(/ (ISBT|Central|Stn|Station|Fort|Otogar|Terminal|CAPU|Tietê)$/, ''), stops: list.map((x) => x[0]), km: list.map((x) => x[1]) });
export const COUNTRIES = {
  india: {
    name: 'India', flag: '🇮🇳', side: 'left', cur: '₹', rate: 1, cattle: true, autos: true, truckArt: true,
    routes: [
      R('in-che-pdy', 'coastal', [['Chennai Koyambedu', 0], ['Kovalam', 40], ['Mahabalipuram', 58], ['Marakkanam', 120], ['Puducherry', 160]]),
      R('in-mum-pun', 'expressway', [['Mumbai Central', 0], ['Panvel', 45], ['Khalapur', 72], ['Lonavala', 96], ['Talegaon', 125], ['Pune Swargate', 155]]),
      R('in-del-agr', 'highway', [['Delhi ISBT', 0], ['Faridabad', 32], ['Palwal', 62], ['Mathura', 148], ['Agra Fort', 205]]),
      R('in-blr-mys', 'highway', [['Bengaluru Majestic', 0], ['Ramanagara', 50], ['Channapatna', 62], ['Mandya', 100], ['Mysuru', 145]]),
      R('in-hyd', 'city', [['Charminar', 0], ['Koti', 3], ['Abids', 4.5], ['Tank Bund', 7], ['Paradise', 10], ['Secunderabad Stn', 12]]),
      R('in-hyd-vjw', 'highway', [['Hyderabad MGBS', 0], ['Hayathnagar', 20], ['Choutuppal', 55], ['Suryapet', 135], ['Kodad', 180], ['Vijayawada PNBS', 275]]),
      R('in-blr-che', 'expressway', [['Bengaluru Majestic', 0], ['Hosur', 40], ['Krishnagiri', 90], ['Vellore', 210], ['Sriperumbudur', 300], ['Chennai Koyambedu', 345]]),
      R('in-ahm-vad', 'expressway', [['Ahmedabad Geeta Mandir', 0], ['Nadiad', 55], ['Anand', 75], ['Vadodara', 110]]),
      R('in-mum-goa', 'coastal', [['Mumbai Central', 0], ['Panvel', 45], ['Mahad', 170], ['Chiplun', 250], ['Ratnagiri', 340], ['Kudal', 480], ['Panaji', 590]]),
      R('in-kol-dig', 'coastal', [['Kolkata Esplanade', 0], ['Kolaghat', 75], ['Contai', 150], ['Digha', 185]]),
      R('in-jai-jsm', 'desert', [['Jaipur Sindhi Camp', 0], ['Ajmer', 135], ['Jodhpur', 335], ['Pokhran', 510], ['Jaisalmer Fort', 620]]),
      R('in-jod-bmr', 'desert', [['Jodhpur Raika Bagh', 0], ['Kalyanpur', 60], ['Balotra', 105], ['Barmer', 200]]),
      R('in-koc-mun', 'ghat', [['Kochi Vyttila', 0], ['Kothamangalam', 50], ['Neriamangalam', 68], ['Adimali', 90], ['Munnar', 125]]),
      R('in-klk-sml', 'ghat', [['Kalka', 0], ['Dharampur', 35], ['Solan', 50], ['Shimla ISBT', 90]]),
      R('in-ddn-mus', 'ghat', [['Dehradun ISBT', 0], ['Rajpur', 10], ['Kolhukhet', 22], ['Mussoorie', 35]]),
      R('in-ghy-shl', 'ghat', [['Guwahati Paltan Bazar', 0], ['Jorabat', 20], ['Nongpoh', 55], ['Umiam', 85], ['Shillong', 100]]),
      R('in-man-leh', 'snow', [['Manali', 0], ['Rohtang', 51], ['Keylong', 115], ['Sarchu', 222], ['Leh', 475]]),
      R('in-sxr-son', 'snow', [['Srinagar', 0], ['Ganderbal', 22], ['Kangan', 40], ['Gund', 55], ['Sonamarg', 80]]),
      R('in-vns-vil', 'village', [['Varanasi Cantt', 0], ['Sarnath Mod', 8], ['Chaubepur', 20], ['Kaithi', 30], ['Ramnagar Gaon', 38]]),
      R('in-mdu-vil', 'village', [['Madurai Periyar', 0], ['Thiruparankundram', 8], ['Thirumangalam', 22], ['Kallupatti', 40], ['Peraiyur', 52]]),
      R('in-vjw-gnt', 'highway', [['Vijayawada PNBS', 0], ['Tadepalli', 5], ['Mangalagiri', 13], ['Nambur', 22], ['Guntur', 34]]),
      R('in-del-cty', 'city', [['Kashmere Gate ISBT', 0], ['Red Fort', 2], ['ITO', 5], ['India Gate', 8], ['AIIMS', 13]]),
      R('in-blr-cty', 'city', [['Majestic', 0], ['MG Road', 5], ['Indiranagar', 9], ['Marathahalli', 17], ['Whitefield', 26]]),
      R('in-che-cty', 'city', [['Chennai Central', 0], ['Egmore', 2], ['T Nagar', 8], ['Guindy', 12], ['Tambaram', 26]]),
    ],
  },
  srilanka: {
    name: 'Sri Lanka', flag: '🇱🇰', side: 'left', cur: 'Rs', rate: 3.4, cattle: true, autos: false,
    routes: [
      R('lk-cmb-gal', 'coastal', [['Colombo Pettah', 0], ['Mount Lavinia', 12], ['Kalutara', 42], ['Bentota', 62], ['Hikkaduwa', 98], ['Galle', 116]]),
      R('lk-kdy-nue', 'ghat', [['Kandy Goods Shed', 0], ['Peradeniya', 6], ['Gampola', 20], ['Ramboda', 50], ['Nuwara Eliya', 77]]),
    ],
  },
  nepal: {
    name: 'Nepal', flag: '🇳🇵', side: 'left', cur: 'Rs', rate: 1.6, cattle: true, autos: false,
    routes: [
      R('np-ktm-pkr', 'ghat', [['Kathmandu Kalanki', 0], ['Naubise', 25], ['Mugling', 110], ['Damauli', 145], ['Pokhara', 200]]),
    ],
  },
  bangladesh: {
    name: 'Bangladesh', flag: '🇧🇩', side: 'left', cur: '৳', rate: 1.42, cattle: true, autos: false,
    routes: [
      R('bd-dhk-ctg', 'highway', [['Dhaka Sayedabad', 0], ['Narayanganj', 20], ['Cumilla', 100], ['Feni', 160], ['Chattogram', 250]]),
    ],
  },
  indonesia: {
    name: 'Indonesia', flag: '🇮🇩', side: 'left', cur: 'Rp', rate: 190, cattle: false, autos: false,
    routes: [
      R('id-jkt-bdg', 'expressway', [['Jakarta Kp. Rambutan', 0], ['Cikarang', 35], ['Purwakarta', 90], ['Padalarang', 130], ['Bandung Leuwipanjang', 150]]),
      R('id-sby-mlg', 'ghat', [['Surabaya Bungurasih', 0], ['Sidoarjo', 20], ['Pandaan', 45], ['Lawang', 70], ['Malang Arjosari', 90]]),
      R('id-bali', 'coastal', [['Denpasar Ubung', 0], ['Sanur', 10], ['Nusa Dua', 25], ['Jimbaran', 33], ['Kuta', 40]]),
    ],
  },
  thailand: {
    name: 'Thailand', flag: '🇹🇭', side: 'left', cur: '฿', rate: 0.38, cattle: false, autos: false,
    routes: [
      R('th-bkk-pty', 'expressway', [['Bangkok Ekkamai', 0], ['Bang Na', 15], ['Chonburi', 80], ['Si Racha', 105], ['Pattaya', 145]]),
      R('th-cnx-pai', 'ghat', [['Chiang Mai Arcade', 0], ['Mae Malai', 35], ['Huai Nam Dang', 75], ['Pai', 135]]),
    ],
  },
  japan: {
    name: 'Japan', flag: '🇯🇵', side: 'left', cur: '¥', rate: 1.75, cattle: false, autos: false,
    routes: [
      R('jp-osa-kyo', 'expressway', [['Osaka Umeda', 0], ['Suita', 12], ['Ibaraki', 22], ['Takatsuki', 30], ['Kyoto Station', 50]]),
      R('jp-tyo-hak', 'ghat', [['Tokyo Shinjuku', 0], ['Atsugi', 45], ['Odawara', 80], ['Hakone-Yumoto', 90], ['Lake Ashi', 105]]),
      R('jp-tyo-cty', 'city', [['Shinjuku', 0], ['Shibuya', 4], ['Roppongi', 7], ['Ginza', 11], ['Tokyo Station', 13]]),
    ],
  },
  uk: {
    name: 'United Kingdom', flag: '🇬🇧', side: 'left', cur: '£', rate: 0.0094, cattle: false, autos: false,
    routes: [
      R('uk-lon-bri', 'expressway', [['London Victoria', 0], ['Croydon', 15], ['Gatwick Airport', 45], ['Crawley', 50], ['Brighton', 85]]),
      R('uk-lon-cty', 'city', [['Victoria', 0], ['Westminster', 1.5], ['Trafalgar Square', 2.5], ["St Paul's", 4.5], ['Tower Bridge', 6.5]]),
      R('uk-gla-ftw', 'ghat', [['Glasgow Buchanan', 0], ['Tarbet', 60], ['Crianlarich', 85], ['Glencoe', 140], ['Fort William', 170]]),
    ],
  },
  australia: {
    name: 'Australia', flag: '🇦🇺', side: 'left', cur: 'A$', rate: 0.018, cattle: false, autos: false,
    routes: [
      R('au-mel-gor', 'coastal', [['Melbourne Southern Cross', 0], ['Geelong', 75], ['Torquay', 95], ['Lorne', 140], ['Apollo Bay', 185]]),
      R('au-syd-cbr', 'expressway', [['Sydney Central', 0], ['Campbelltown', 55], ['Mittagong', 110], ['Goulburn', 195], ['Canberra', 285]]),
    ],
  },
  southafrica: {
    name: 'South Africa', flag: '🇿🇦', side: 'left', cur: 'R', rate: 0.21, cattle: false, autos: false,
    routes: [
      R('za-cpt-pnt', 'coastal', [['Cape Town Civic Centre', 0], ['Muizenberg', 25], ["Simon's Town", 42], ['Cape Point', 60]]),
    ],
  },
  kenya: {
    name: 'Kenya', flag: '🇰🇪', side: 'left', cur: 'KSh', rate: 1.5, cattle: true, autos: false,
    routes: [
      R('ke-nbo-nak', 'highway', [['Nairobi Country Bus', 0], ['Limuru', 35], ['Naivasha', 90], ['Gilgil', 120], ['Nakuru', 160]]),
    ],
  },
  turkey: {
    name: 'Turkey', flag: '🇹🇷', side: 'right', cur: '₺', rate: 0.39, cattle: false, autos: false,
    routes: [
      R('tr-ist-brs', 'expressway', [['Istanbul Esenler', 0], ['Gebze', 55], ['Osmangazi Köprüsü', 75], ['Orhangazi', 120], ['Bursa Terminal', 155]]),
      R('tr-ant-kon', 'ghat', [['Antalya Otogar', 0], ['Akseki', 150], ['Seydişehir', 210], ['Çumra', 285], ['Konya Otogar', 325]]),
      R('tr-erz', 'snow', [['Erzurum', 0], ['Pasinler', 40], ['Horasan', 80], ['Sarıkamış', 150], ['Kars', 205]]),
    ],
  },
  usa: {
    name: 'USA', flag: '🇺🇸', side: 'right', cur: '$', rate: 0.012, cattle: false, autos: false,
    routes: [
      R('us-lv-dv', 'desert', [['Las Vegas Strip', 0], ['Pahrump', 100], ['Shoshone', 150], ['Furnace Creek', 230]]),
      R('us-den-asp', 'snow', [['Denver Union Stn', 0], ['Idaho Springs', 55], ['Leadville', 165], ['Twin Lakes', 185], ['Aspen', 255]]),
      R('us-sf-mon', 'coastal', [['San Francisco', 0], ['Pacifica', 20], ['Half Moon Bay', 45], ['Santa Cruz', 120], ['Monterey', 190]]),
      R('us-nyc', 'city', [['Port Authority', 0], ['Times Square', 1], ['Union Square', 4], ['SoHo', 6], ['Battery Park', 9]]),
    ],
  },
  canada: {
    name: 'Canada', flag: '🇨🇦', side: 'right', cur: 'C$', rate: 0.016, cattle: false, autos: false,
    routes: [
      R('ca-van-whi', 'snow', [['Vancouver Pacific Central', 0], ['Horseshoe Bay', 20], ['Squamish', 65], ['Whistler', 125]]),
    ],
  },
  mexico: {
    name: 'Mexico', flag: '🇲🇽', side: 'right', cur: 'MX$', rate: 0.21, cattle: false, autos: false,
    routes: [
      R('mx-cdmx-pue', 'expressway', [['CDMX TAPO', 0], ['Chalco', 35], ['Río Frío', 60], ['San Martín Texmelucan', 90], ['Puebla CAPU', 130]]),
    ],
  },
  brazil: {
    name: 'Brazil', flag: '🇧🇷', side: 'right', cur: 'R$', rate: 0.066, cattle: false, autos: false,
    routes: [
      R('br-rio-sao', 'expressway', [['Rio Novo Rio', 0], ['Volta Redonda', 125], ['Resende', 160], ['São José dos Campos', 340], ['São Paulo Tietê', 430]]),
    ],
  },
  germany: {
    name: 'Germany', flag: '🇩🇪', side: 'right', cur: '€', rate: 0.011, cattle: false, autos: false,
    routes: [
      R('de-muc-sal', 'expressway', [['München ZOB', 0], ['Holzkirchen', 35], ['Rosenheim', 70], ['Chiemsee', 95], ['Salzburg', 145]]),
      R('de-ber', 'city', [['Alexanderplatz', 0], ['Unter den Linden', 1.5], ['Potsdamer Platz', 3.5], ['Checkpoint Charlie', 4.5], ['Kreuzberg', 6.5]]),
    ],
  },
  france: {
    name: 'France', flag: '🇫🇷', side: 'right', cur: '€', rate: 0.011, cattle: false, autos: false,
    routes: [
      R('fr-nce-mco', 'coastal', [['Nice Port', 0], ['Villefranche-sur-Mer', 6], ['Èze', 12], ['Monaco', 20]]),
      R('fr-par', 'city', [['Gare de Lyon', 0], ['Bastille', 1.5], ['Hôtel de Ville', 3], ['Louvre', 4.5], ['Champs-Élysées', 7.5]]),
    ],
  },
  italy: {
    name: 'Italy', flag: '🇮🇹', side: 'right', cur: '€', rate: 0.011, cattle: false, autos: false,
    routes: [
      R('it-amalfi', 'coastal', [['Sorrento', 0], ['Positano', 18], ['Praiano', 24], ['Amalfi', 35], ['Salerno', 60]]),
      R('it-dolomiti', 'snow', [['Bolzano', 0], ['Ortisei', 35], ['Passo Sella', 55], ['Canazei', 70]]),
    ],
  },
  spain: {
    name: 'Spain', flag: '🇪🇸', side: 'right', cur: '€', rate: 0.011, cattle: false, autos: false,
    routes: [
      R('es-mad-tol', 'expressway', [['Madrid Plaza Elíptica', 0], ['Getafe', 13], ['Illescas', 37], ['Olías del Rey', 64], ['Toledo', 72]]),
    ],
  },
  egypt: {
    name: 'Egypt', flag: '🇪🇬', side: 'right', cur: 'E£', rate: 0.58, cattle: false, autos: false,
    routes: [
      R('eg-cai-alx', 'desert', [['Cairo Turgoman', 0], ['6th of October', 32], ['Wadi El Natrun', 95], ['Borg El Arab', 185], ['Alexandria Moharam Bey', 220]]),
    ],
  },
  uae: {
    name: 'UAE', flag: '🇦🇪', side: 'right', cur: 'AED', rate: 0.044, cattle: false, autos: false,
    routes: [
      R('ae-dxb-auh', 'expressway', [['Dubai Al Ghubaiba', 0], ['Jebel Ali', 40], ['Ghantoot', 75], ['Al Shahama', 115], ['Abu Dhabi Central', 150]]),
      R('ae-dxb-hat', 'desert', [['Dubai Union', 0], ['Al Lisaili', 45], ['Madam', 80], ['Hatta', 130]]),
    ],
  },
  china: {
    name: 'China', flag: '🇨🇳', side: 'right', cur: 'CN¥', rate: 0.084, cattle: false, autos: false,
    routes: [
      R('cn-gui-ysh', 'highway', [['Guilin Bus Station', 0], ['Lingchuan', 15], ['Yanshan', 30], ['Baisha', 50], ['Yangshuo', 65]]),
    ],
  },
};

// cumulative km for a route's stops (free-drive routes get plausible random spacing)
export function routeKm(route, roadType, seed = 1) {
  if (route.km && route.km.length === route.stops.length) return route.km;
  let s = (seed >>> 0) || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const city = roadType === 'city', out = [0];
  for (let k = 1; k < route.stops.length; k++) out.push(+(out[k - 1] + (city ? 1.5 + rnd() * 2.5 : 6 + rnd() * 14)).toFixed(1));
  return out;
}

export const BUSES = [
  { id: 'city', tank: 200, name: 'City Ordinary', price: 0, seats: 40, top: 70, accel: 1.15, mass: 11000, len: 11, wid: 2.5, hei: 3.1, grip: 1.0, comfort: 0.8, fare: 1.0, decks: 1, body: '#c0392b', stripe: '#f1c40f', roof: '#ecf0f1' },
  { id: 'mini', tank: 100, name: 'Mini Bus', price: 60000, seats: 22, top: 85, accel: 1.5, mass: 6000, len: 7.6, wid: 2.3, hei: 2.9, grip: 1.05, comfort: 0.9, fare: 1.1, decks: 1, body: '#2980b9', stripe: '#ecf0f1', roof: '#ecf0f1' },
  { id: 'express', tank: 350, name: 'Express Coach', price: 150000, seats: 45, top: 100, accel: 1.25, mass: 12500, len: 12, wid: 2.55, hei: 3.4, grip: 1.0, comfort: 1.0, fare: 1.35, decks: 1, body: '#ecf0f1', stripe: '#16a085', roof: '#bdc3c7' },
  { id: 'sleeper', tank: 400, name: 'Sleeper Coach', price: 260000, seats: 30, top: 95, accel: 1.1, mass: 14000, len: 12.5, wid: 2.6, hei: 3.7, grip: 0.98, comfort: 1.15, fare: 2.1, decks: 1, body: '#8e44ad', stripe: '#f39c12', roof: '#ecf0f1' },
  { id: 'luxury', tank: 450, name: 'Luxury Multi-axle', price: 420000, seats: 49, top: 115, accel: 1.35, mass: 15500, len: 13.7, wid: 2.6, hei: 3.6, grip: 1.08, comfort: 1.3, fare: 2.0, decks: 1, body: '#1c2833', stripe: '#d35400', roof: '#2c3e50' },
  { id: 'dd', tank: 250, name: 'Double Decker', price: 330000, seats: 70, top: 65, accel: 1.0, mass: 16000, len: 11.2, wid: 2.55, hei: 4.4, grip: 0.92, comfort: 0.95, fare: 1.2, decks: 2, body: '#c0392b', stripe: '#ecf0f1', roof: '#c0392b' },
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

// diesel, ₹ per litre (converted with the country rate for display)
export const DIESEL = 92;
// low-fuel reserve: warn at 15 % of the tank, critical at 7 %
export const RESERVE = 0.15, CRITICAL = 0.07;
export const DRIVER_COST = 25000;
export const START_MONEY = 40000;
