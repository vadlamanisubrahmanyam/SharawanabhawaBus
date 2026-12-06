// Custom routes: a gazetteer of real cities (lat/lon) per country, real land border crossings between the
// countries in the game, and a planner that turns "from → via → to" into a route with real road distances.
import { COUNTRIES, ROAD_TYPES } from './data.js';

// [name, lat, lon]
export const CITIES = {
  india: [['Delhi', 28.61, 77.21], ['Agra', 27.18, 78.01], ['Jaipur', 26.91, 75.79], ['Chandigarh', 30.73, 76.78], ['Amritsar', 31.63, 74.87], ['Shimla', 31.10, 77.17], ['Dehradun', 30.32, 78.03],
    ['Lucknow', 26.85, 80.95], ['Varanasi', 25.32, 82.99], ['Gorakhpur', 26.76, 83.37], ['Patna', 25.59, 85.14], ['Muzaffarpur', 26.12, 85.39], ['Siliguri', 26.73, 88.40], ['Guwahati', 26.14, 91.74], ['Shillong', 25.58, 91.89],
    ['Kolkata', 22.57, 88.36], ['Bhubaneswar', 20.30, 85.82], ['Visakhapatnam', 17.69, 83.22], ['Vijayawada', 16.51, 80.65], ['Hyderabad', 17.39, 78.49], ['Nagpur', 21.15, 79.09], ['Bhopal', 23.26, 77.41], ['Indore', 22.72, 75.86],
    ['Ahmedabad', 23.02, 72.57], ['Vadodara', 22.31, 73.18], ['Udaipur', 24.59, 73.71], ['Jodhpur', 26.24, 73.02], ['Jaisalmer', 26.92, 70.91], ['Mumbai', 19.08, 72.88], ['Pune', 18.52, 73.86], ['Nashik', 20.00, 73.79],
    ['Panaji', 15.50, 73.83], ['Mangaluru', 12.91, 74.86], ['Bengaluru', 12.97, 77.59], ['Mysuru', 12.30, 76.64], ['Chennai', 13.08, 80.27], ['Mahabalipuram', 12.62, 80.19], ['Puducherry', 11.94, 79.81],
    ['Coimbatore', 11.02, 76.96], ['Madurai', 9.93, 78.12], ['Kochi', 9.93, 76.27], ['Munnar', 10.09, 77.06], ['Thiruvananthapuram', 8.52, 76.94], ['Kanyakumari', 8.08, 77.54], ['Manali', 32.24, 77.19], ['Leh', 34.15, 77.58], ['Srinagar', 34.08, 74.80]],
  srilanka: [['Colombo', 6.93, 79.86], ['Negombo', 7.21, 79.84], ['Kandy', 7.29, 80.63], ['Nuwara Eliya', 6.95, 80.79], ['Galle', 6.05, 80.22], ['Matara', 5.95, 80.55], ['Anuradhapura', 8.31, 80.40], ['Trincomalee', 8.59, 81.21], ['Jaffna', 9.66, 80.03]],
  nepal: [['Kathmandu', 27.72, 85.32], ['Bhaktapur', 27.67, 85.43], ['Pokhara', 28.21, 83.99], ['Bharatpur (Chitwan)', 27.68, 84.43], ['Butwal', 27.70, 83.45], ['Bhairahawa', 27.50, 83.45], ['Lumbini', 27.48, 83.28], ['Birgunj', 27.01, 84.88], ['Hetauda', 27.43, 85.03], ['Janakpur', 26.73, 85.92], ['Biratnagar', 26.45, 87.27], ['Dharan', 26.81, 87.28], ['Birtamod', 26.64, 87.99]],
  bangladesh: [['Dhaka', 23.81, 90.41], ['Jashore', 23.17, 89.21], ['Khulna', 22.85, 89.54], ['Rajshahi', 24.37, 88.60], ['Bogura', 24.85, 89.37], ['Sylhet', 24.89, 91.87], ['Cumilla', 23.46, 91.18], ['Chattogram', 22.36, 91.78], ["Cox's Bazar", 21.43, 92.01], ['Mymensingh', 24.75, 90.41]],
  indonesia: [['Jakarta', -6.21, 106.85], ['Bogor', -6.60, 106.80], ['Bandung', -6.92, 107.62], ['Cirebon', -6.71, 108.56], ['Semarang', -6.97, 110.42], ['Yogyakarta', -7.80, 110.36], ['Solo', -7.57, 110.82], ['Surabaya', -7.25, 112.75], ['Malang', -7.98, 112.63], ['Banyuwangi', -8.22, 114.37]],
  thailand: [['Bangkok', 13.76, 100.50], ['Ayutthaya', 14.35, 100.57], ['Pattaya', 12.93, 100.88], ['Rayong', 12.68, 101.28], ['Hua Hin', 12.57, 99.96], ['Kanchanaburi', 14.02, 99.53], ['Nakhon Ratchasima', 14.98, 102.10], ['Khon Kaen', 16.43, 102.84], ['Udon Thani', 17.41, 102.79], ['Phitsanulok', 16.82, 100.26], ['Chiang Mai', 18.79, 98.98], ['Chiang Rai', 19.91, 99.84], ['Pai', 19.36, 98.44]],
  japan: [['Tokyo', 35.68, 139.69], ['Yokohama', 35.44, 139.64], ['Hakone', 35.23, 139.11], ['Shizuoka', 34.98, 138.38], ['Nagoya', 35.18, 136.91], ['Kyoto', 35.01, 135.77], ['Osaka', 34.69, 135.50], ['Kobe', 34.69, 135.20], ['Okayama', 34.66, 133.92], ['Hiroshima', 34.39, 132.46], ['Sendai', 38.27, 140.87], ['Nikko', 36.72, 139.70]],
  uk: [['London', 51.51, -0.13], ['Brighton', 50.82, -0.14], ['Dover', 51.13, 1.31], ['Oxford', 51.75, -1.26], ['Bristol', 51.45, -2.59], ['Cardiff', 51.48, -3.18], ['Birmingham', 52.49, -1.89], ['Manchester', 53.48, -2.24], ['Liverpool', 53.41, -2.98], ['Leeds', 53.80, -1.55], ['York', 53.96, -1.08], ['Newcastle', 54.98, -1.61], ['Edinburgh', 55.95, -3.19], ['Glasgow', 55.86, -4.25], ['Fort William', 56.82, -5.11], ['Inverness', 57.48, -4.22]],
  australia: [['Sydney', -33.87, 151.21], ['Newcastle', -32.93, 151.78], ['Canberra', -35.28, 149.13], ['Wollongong', -34.42, 150.89], ['Melbourne', -37.81, 144.96], ['Geelong', -38.15, 144.36], ['Apollo Bay', -38.76, 143.67], ['Ballarat', -37.56, 143.85], ['Albury', -36.08, 146.92], ['Brisbane', -27.47, 153.03], ['Gold Coast', -28.02, 153.40], ['Byron Bay', -28.64, 153.61], ['Adelaide', -34.93, 138.60]],
  southafrica: [['Cape Town', -33.92, 18.42], ['Stellenbosch', -33.93, 18.86], ['Hermanus', -34.42, 19.23], ['George', -33.96, 22.46], ['Gqeberha', -33.96, 25.60], ['Bloemfontein', -29.09, 26.16], ['Johannesburg', -26.20, 28.05], ['Pretoria', -25.75, 28.19], ['Durban', -29.86, 31.02], ['Mbombela', -25.47, 30.97]],
  kenya: [['Nairobi', -1.29, 36.82], ['Thika', -1.03, 37.07], ['Naivasha', -0.72, 36.43], ['Nakuru', -0.30, 36.07], ['Eldoret', 0.51, 35.27], ['Kisumu', -0.09, 34.77], ['Nyeri', -0.42, 36.95], ['Machakos', -1.52, 37.26], ['Voi', -3.40, 38.56], ['Mombasa', -4.04, 39.67], ['Malindi', -3.22, 40.12]],
  turkey: [['Istanbul', 41.01, 28.98], ['Edirne', 41.68, 26.56], ['Bursa', 40.19, 29.06], ['Izmir', 38.42, 27.14], ['Ankara', 39.93, 32.86], ['Eskişehir', 39.78, 30.52], ['Konya', 37.87, 32.48], ['Antalya', 36.90, 30.70], ['Nevşehir (Cappadocia)', 38.62, 34.71], ['Samsun', 41.29, 36.33], ['Trabzon', 41.00, 39.72], ['Erzurum', 39.90, 41.27], ['Kars', 40.60, 43.10]],
  usa: [['New York', 40.71, -74.01], ['Philadelphia', 39.95, -75.17], ['Washington DC', 38.91, -77.04], ['Boston', 42.36, -71.06], ['Albany', 42.65, -73.76], ['Buffalo', 42.89, -78.88], ['Detroit', 42.33, -83.05], ['Chicago', 41.88, -87.63], ['Seattle', 47.61, -122.33], ['Bellingham', 48.75, -122.48],
    ['San Francisco', 37.77, -122.42], ['Monterey', 36.60, -121.89], ['Los Angeles', 34.05, -118.24], ['San Diego', 32.72, -117.16], ['Las Vegas', 36.17, -115.14], ['Phoenix', 33.45, -112.07], ['Denver', 39.74, -104.99], ['El Paso', 31.76, -106.49], ['San Antonio', 29.42, -98.49], ['Laredo', 27.53, -99.48], ['Houston', 29.76, -95.37]],
  canada: [['Vancouver', 49.28, -123.12], ['Surrey', 49.19, -122.85], ['Whistler', 50.12, -122.95], ['Kamloops', 50.67, -120.33], ['Calgary', 51.05, -114.07], ['Banff', 51.18, -115.57], ['Toronto', 43.65, -79.38], ['Hamilton', 43.26, -79.87], ['Niagara Falls', 43.09, -79.08], ['London ON', 42.98, -81.25], ['Windsor', 42.31, -83.04], ['Ottawa', 45.42, -75.70], ['Montréal', 45.50, -73.57], ['Québec City', 46.81, -71.21]],
  mexico: [['Mexico City', 19.43, -99.13], ['Puebla', 19.04, -98.21], ['Querétaro', 20.59, -100.39], ['Guadalajara', 20.66, -103.35], ['Oaxaca', 17.07, -96.73], ['Monterrey', 25.69, -100.32], ['Saltillo', 25.42, -101.00], ['Nuevo Laredo', 27.48, -99.51], ['Chihuahua', 28.63, -106.07], ['Ciudad Juárez', 31.69, -106.42], ['Tijuana', 32.51, -117.04], ['Ensenada', 31.87, -116.60], ['Mexicali', 32.62, -115.45]],
  brazil: [['Rio de Janeiro', -22.91, -43.17], ['Petrópolis', -22.51, -43.18], ['São Paulo', -23.55, -46.63], ['Santos', -23.96, -46.33], ['Campinas', -22.91, -47.06], ['Curitiba', -25.43, -49.27], ['Florianópolis', -27.60, -48.55], ['Belo Horizonte', -19.92, -43.94], ['Brasília', -15.79, -47.88], ['Vitória', -20.32, -40.34]],
  germany: [['Berlin', 52.52, 13.40], ['Hamburg', 53.55, 9.99], ['Hannover', 52.38, 9.73], ['Leipzig', 51.34, 12.37], ['Dresden', 51.05, 13.74], ['Köln', 50.94, 6.96], ['Frankfurt', 50.11, 8.68], ['Saarbrücken', 49.24, 6.99], ['Stuttgart', 48.78, 9.18], ['Karlsruhe', 49.01, 8.40], ['Freiburg', 47.99, 7.84], ['Nürnberg', 49.45, 11.08], ['München', 48.14, 11.58], ['Garmisch-Partenkirchen', 47.49, 11.10]],
  france: [['Paris', 48.86, 2.35], ['Lille', 50.63, 3.06], ['Reims', 49.26, 4.03], ['Metz', 49.12, 6.18], ['Strasbourg', 48.57, 7.75], ['Dijon', 47.32, 5.04], ['Lyon', 45.76, 4.84], ['Grenoble', 45.19, 5.72], ['Marseille', 43.30, 5.37], ['Nice', 43.70, 7.27], ['Menton', 43.78, 7.50], ['Montpellier', 43.61, 3.88], ['Perpignan', 42.70, 2.90], ['Toulouse', 43.60, 1.44], ['Bordeaux', 44.84, -0.58], ['Biarritz', 43.48, -1.56]],
  italy: [['Milano', 45.46, 9.19], ['Torino', 45.07, 7.69], ['Genova', 44.41, 8.93], ['Sanremo', 43.82, 7.78], ['Verona', 45.44, 10.99], ['Venezia', 45.44, 12.32], ['Bolzano', 46.50, 11.35], ['Bologna', 44.49, 11.34], ['Firenze', 43.77, 11.26], ['Pisa', 43.72, 10.40], ['Roma', 41.90, 12.50], ['Napoli', 40.85, 14.27], ['Sorrento', 40.63, 14.38], ['Salerno', 40.68, 14.77]],
  spain: [['Madrid', 40.42, -3.70], ['Toledo', 39.86, -4.02], ['Zaragoza', 41.65, -0.89], ['Barcelona', 41.39, 2.17], ['Girona', 41.98, 2.82], ['Valencia', 39.47, -0.38], ['Sevilla', 37.39, -5.98], ['Granada', 37.18, -3.60], ['Málaga', 36.72, -4.42], ['Bilbao', 43.26, -2.93], ['San Sebastián', 43.32, -1.98], ['Pamplona', 42.81, -1.65]],
  egypt: [['Cairo', 30.04, 31.24], ['Giza', 30.01, 31.21], ['Alexandria', 31.20, 29.92], ['Tanta', 30.79, 31.00], ['Port Said', 31.26, 32.30], ['Ismailia', 30.60, 32.27], ['Suez', 29.97, 32.53], ['Hurghada', 27.26, 33.81], ['Luxor', 25.69, 32.64], ['Aswan', 24.09, 32.90]],
  uae: [['Dubai', 25.20, 55.27], ['Sharjah', 25.35, 55.39], ['Ajman', 25.41, 55.45], ['Ras Al Khaimah', 25.79, 55.94], ['Fujairah', 25.13, 56.33], ['Hatta', 24.80, 56.12], ['Al Ain', 24.21, 55.74], ['Abu Dhabi', 24.45, 54.38]],
  china: [['Beijing', 39.90, 116.41], ['Tianjin', 39.13, 117.20], ['Shanghai', 31.23, 121.47], ['Hangzhou', 30.27, 120.16], ['Nanjing', 32.06, 118.80], ['Guangzhou', 23.13, 113.26], ['Shenzhen', 22.54, 114.06], ['Guilin', 25.27, 110.29], ['Yangshuo', 24.78, 110.49], ['Chengdu', 30.57, 104.07], ["Xi'an", 34.34, 108.94], ['Kunming', 25.04, 102.71]],
};

// Real road border crossings between countries in the game (both sides drive on the same side of the road).
// kind: full = exit immigration + entry immigration + customs; open = open border (ID check + vehicle customs permit);
// schengen = no fixed controls, police may pick vehicles for a spot check.
// fee: border charges in ₹ (converted for display); permit: one-off cross-border route permit for the company.
export const BORDERS = [
  { id: 'in-np-sun', a: 'india', b: 'nepal', name: 'Sunauli – Belahiya', posts: ['Sunauli', 'Belahiya'], at: [27.47, 83.46], kind: 'open', fee: 1500, permit: 6000, note: 'Open border for Indian & Nepali citizens · Nepal customs “Bhansar” permit for the bus' },
  { id: 'in-np-rax', a: 'india', b: 'nepal', name: 'Raxaul – Birgunj', posts: ['Raxaul', 'Birgunj'], at: [27.00, 84.86], kind: 'open', fee: 1500, permit: 6000, note: 'Busiest India–Nepal crossing · Bhansar vehicle permit, ID check' },
  { id: 'in-np-kak', a: 'india', b: 'nepal', name: 'Panitanki – Kakarbhitta', posts: ['Panitanki', 'Kakarbhitta'], at: [26.63, 88.13], kind: 'open', fee: 1500, permit: 6000, note: 'Mechi bridge · Bhansar vehicle permit, ID check' },
  { id: 'in-bd-pet', a: 'india', b: 'bangladesh', name: 'Petrapole – Benapole', posts: ['Petrapole ICP', 'Benapole'], at: [23.04, 88.89], kind: 'full', fee: 2500, permit: 15000, note: 'Integrated Check Post · passports + visas, luggage X-ray, vehicle papers' },
  { id: 'in-bd-daw', a: 'india', b: 'bangladesh', name: 'Dawki – Tamabil', posts: ['Dawki ICP', 'Tamabil'], at: [25.18, 92.02], kind: 'full', fee: 2500, permit: 15000, note: 'Meghalaya hills crossing · passports + visas, customs' },
  { id: 'us-ca-bla', a: 'usa', b: 'canada', name: 'Blaine – Douglas (Peace Arch)', posts: ['Blaine', 'Douglas'], at: [49.00, -122.75], kind: 'full', fee: 1200, permit: 12000, note: 'CBP / CBSA · passports, eManifest, everyone off with luggage' },
  { id: 'us-ca-buf', a: 'usa', b: 'canada', name: 'Buffalo – Fort Erie (Peace Bridge)', posts: ['Buffalo', 'Fort Erie'], at: [42.91, -78.90], kind: 'full', fee: 1200, permit: 12000, note: 'CBP / CBSA · passports, eManifest, luggage inspection' },
  { id: 'us-ca-det', a: 'usa', b: 'canada', name: 'Detroit – Windsor (Ambassador Bridge)', posts: ['Detroit', 'Windsor'], at: [42.31, -83.07], kind: 'full', fee: 1200, permit: 12000, note: 'CBP / CBSA · passports, eManifest' },
  { id: 'us-ca-lac', a: 'usa', b: 'canada', name: 'Champlain – Lacolle', posts: ['Champlain', 'Lacolle'], at: [45.01, -73.45], kind: 'full', fee: 1200, permit: 12000, note: 'I-87 / A-15 · passports, eManifest' },
  { id: 'us-mx-sy', a: 'usa', b: 'mexico', name: 'San Ysidro – Tijuana', posts: ['San Ysidro', 'El Chaparral'], at: [32.54, -117.03], kind: 'full', fee: 2000, permit: 14000, note: 'World’s busiest land crossing · passports, FMM forms, Aduana red/green light' },
  { id: 'us-mx-lar', a: 'usa', b: 'mexico', name: 'Laredo – Nuevo Laredo', posts: ['Laredo', 'Nuevo Laredo'], at: [27.50, -99.50], kind: 'full', fee: 2000, permit: 14000, note: 'Puente Internacional · passports, FMM, Aduana inspection' },
  { id: 'us-mx-elp', a: 'usa', b: 'mexico', name: 'El Paso – Ciudad Juárez', posts: ['El Paso', 'Ciudad Juárez'], at: [31.75, -106.45], kind: 'full', fee: 2000, permit: 14000, note: 'Bridge of the Americas · passports, FMM, Aduana' },
  { id: 'de-fr-keh', a: 'germany', b: 'france', name: 'Kehl – Strasbourg (Europabrücke)', posts: ['Kehl', 'Strasbourg'], at: [48.57, 7.80], kind: 'schengen', fee: 0, permit: 0, note: 'Schengen: no passport control · police spot checks possible' },
  { id: 'de-fr-saa', a: 'germany', b: 'france', name: 'Goldene Bremm (Saarbrücken – Forbach)', posts: ['Goldene Bremm', 'Forbach'], at: [49.20, 6.95], kind: 'schengen', fee: 0, permit: 0, note: 'Schengen · A6 / A320 · police spot checks possible' },
  { id: 'fr-it-men', a: 'france', b: 'italy', name: 'Menton – Ventimiglia', posts: ['Menton', 'Ventimiglia'], at: [43.79, 7.53], kind: 'schengen', fee: 0, permit: 0, note: 'Schengen · coastal crossing, frequent police checks' },
  { id: 'fr-it-fre', a: 'france', b: 'italy', name: 'Fréjus Tunnel', posts: ['Modane', 'Bardonecchia'], at: [45.13, 6.68], kind: 'schengen', fee: 4500, permit: 0, note: 'Schengen · 12.9 km Alpine tunnel toll' },
  { id: 'fr-es-per', a: 'france', b: 'spain', name: 'Le Perthus – La Jonquera', posts: ['Le Perthus', 'La Jonquera'], at: [42.47, 2.86], kind: 'schengen', fee: 0, permit: 0, note: 'Schengen · AP-7 / A9 · police spot checks possible' },
  { id: 'fr-es-hen', a: 'france', b: 'spain', name: 'Hendaye – Irun', posts: ['Hendaye', 'Irun'], at: [43.36, -1.78], kind: 'schengen', fee: 0, permit: 0, note: 'Schengen · Bidasoa bridge · spot checks possible' },
  { id: 'de-it-bre', a: 'germany', b: 'italy', name: 'Brenner Pass (via Austria)', posts: ['Kufstein', 'Brennero'], at: [47.00, 11.51], kind: 'schengen', fee: 3500, permit: 0, note: 'Schengen transit through Austria · Brenner motorway toll' },
];

export const BORDER_KINDS = {
  full: { name: 'Customs & Immigration', icon: '🛂' },
  open: { name: 'Open border · vehicle customs', icon: '🛃' },
  schengen: { name: 'Schengen · spot checks', icon: '🇪🇺' },
};

const R_EARTH = 6371;
export function haversine(a, b) {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}
// straight line → driving distance (roads wind; flat countries less, hilly ones more)
const WIND = { ghat: 1.45, snow: 1.45, village: 1.3, coastal: 1.15, city: 1.3, desert: 1.12, expressway: 1.15, highway: 1.22 };
export const roadKm = (a, b, road) => haversine(a, b) * (WIND[road] || 1.25);

export const cityLL = (country, name) => { const c = (CITIES[country] || []).find((x) => x[0] === name); return c ? [c[1], c[2]] : null; };
export const bordersFor = (a) => BORDERS.filter((x) => x.a === a || x.b === a);
export const neighbours = (a) => [...new Set(bordersFor(a).map((x) => (x.a === a ? x.b : x.a)))];
export const crossings = (a, b) => BORDERS.filter((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));

export const MAX_KM = 1500;

// plan = { from: {country, city}, to: {country, city}, via: [{country, city}], road, borderId }
// returns a route object the game can drive, or { error }
export function buildRoute(plan) {
  const A = plan.from.country, B = plan.to.country, road = plan.road || 'highway';
  if (!plan.from.city || !plan.to.city) return { error: 'Pick a start and a destination' };
  if (A === B && plan.from.city === plan.to.city) return { error: 'Start and destination are the same' };
  let border = null;
  if (A !== B) {
    const opts = crossings(A, B);
    if (!opts.length) return { error: `No road border between ${COUNTRIES[A].name} and ${COUNTRIES[B].name} in the game` };
    border = opts.find((x) => x.id === plan.borderId) || bestCrossing(plan, opts, road);
  }
  // waypoints in order; vias sit on the side of the border whose country they belong to
  const pts = [{ name: plan.from.city, ll: cityLL(A, plan.from.city), country: A, stop: true }];
  const via = (plan.via || []).filter((v) => v.city);
  for (const v of via.filter((v) => v.country === A)) pts.push({ name: v.city, ll: cityLL(A, v.city), country: A, stop: true });
  if (border) {
    const p0 = border.a === A ? border.posts[0] : border.posts[1], p1 = border.a === A ? border.posts[1] : border.posts[0];
    pts.push({ name: p0, ll: border.at, country: A, stop: false, border: 0 });
    pts.push({ name: p1, ll: border.at, country: B, stop: false, border: 1 });
    for (const v of via.filter((v) => v.country === B)) pts.push({ name: v.city, ll: cityLL(B, v.city), country: B, stop: true });
  }
  pts.push({ name: plan.to.city, ll: cityLL(B, plan.to.city), country: B, stop: true });
  if (pts.some((p) => !p.ll)) return { error: 'Unknown city' };
  // fill long legs with real towns that lie on the way, so the trip has intermediate stops
  const full = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const p = pts[k], q = pts[k - 1];
    if (p.border !== 1 && q.border !== 0) {
      const leg = haversine(q.ll, p.ll), used = new Set(pts.map((x) => x.name));
      const cand = (CITIES[p.country] || []).filter((c) => !used.has(c[0])).map((c) => ({ c, a: haversine(q.ll, [c[1], c[2]]), b: haversine([c[1], c[2]], p.ll) }))
        .filter((o) => o.a > 15 && o.b > 15).map((o) => ({ ...o, r: (o.a + o.b) / leg }));
      // towns roughly on the way; on long legs accept the best detour (roads bend through the big towns)
      let pick = cand.filter((o) => o.r < 1.15);
      if (!pick.length && leg > 120) pick = cand.filter((o) => o.r < 1.7).sort((x, y) => x.r - y.r).slice(0, 1);
      pick = pick.sort((x, y) => x.a - y.a).slice(0, 3);
      for (const o of pick) full.push({ name: o.c[0], ll: [o.c[1], o.c[2]], country: p.country, stop: true });
    }
    full.push(p);
  }
  pts.length = 0; pts.push(...full);
  let km = 0; const stops = [], kms = [], lls = []; let borderKm = null;
  pts.forEach((p, k) => {
    if (k > 0) km += p.border === 1 ? 0.6 : Math.max(2, roadKm(pts[k - 1].ll, p.ll, road));
    if (p.border === 0) borderKm = km;
    if (p.stop) { stops.push(p.name); kms.push(+km.toFixed(1)); lls.push(p.ll); }
  });
  for (let k = 1; k < kms.length; k++) if (kms[k] <= kms[k - 1]) kms[k] = +(kms[k - 1] + 2).toFixed(1);
  // at least 4 stops: add local halts on the longest legs (away from the border post)
  const HALTS = road === 'city' ? ['Market Square', 'Hospital', 'Main Junction', 'College'] : ['Highway Junction', 'Bypass Stop', 'Midway Halt', 'Market Village'];
  for (let h = 0; stops.length < 4 && h < 4; h++) {
    let bi = 1, bl = 0; for (let k = 1; k < kms.length; k++) if (kms[k] - kms[k - 1] > bl) { bl = kms[k] - kms[k - 1]; bi = k; }
    let at = (kms[bi - 1] + kms[bi]) / 2;
    if (borderKm != null && Math.abs(at - borderKm) < Math.max(4, bl * 0.2)) at = at < borderKm ? (kms[bi - 1] + borderKm) / 2 : (borderKm + kms[bi]) / 2;
    stops.splice(bi, 0, HALTS[h]); kms.splice(bi, 0, +at.toFixed(1));
    const f = (at - kms[bi - 1]) / Math.max(0.1, kms[bi + 1] - kms[bi - 1]), A0 = lls[bi - 1], A1 = lls[bi];
    lls.splice(bi, 0, A0 && A1 ? [A0[0] + (A1[0] - A0[0]) * f, A0[1] + (A1[1] - A0[1]) * f] : null);
  }
  const total = kms[kms.length - 1];
  if (total > MAX_KM) return { error: `${Math.round(total)} km is too long for one trip (max ${MAX_KM} km) — add a closer destination` };
  if (border && (borderKm < 3 || total - borderKm < 3)) return { error: 'Start and end a few km away from the border post' };
  const id = 'cu-' + [A, plan.from.city, ...via.map((v) => v.city), border ? border.id : '', B, plan.to.city, road].join('|').replace(/[^\w|-]/g, '').toLowerCase().slice(0, 90);
  return {
    id, custom: true, road, from: plan.from.city, to: plan.to.city, stops, km: kms, ll: lls,
    fromCountry: A, toCountry: B,
    border: border ? { ...border, km: +borderKm.toFixed(1), from: A, into: B } : null,
    plan: JSON.parse(JSON.stringify(plan)),
  };
}

function bestCrossing(plan, opts, road) {
  const a = cityLL(plan.from.country, plan.from.city), b = cityLL(plan.to.country, plan.to.city);
  let best = opts[0], bd = 1e9;
  for (const o of opts) { const d = roadKm(a, o.at, road) + roadKm(o.at, b, road); if (d < bd) { bd = d; best = o; } }
  return best;
}

export const suggestRoad = (km) => (km > 120 ? 'highway' : km > 40 ? 'highway' : 'city');
export const ROAD_CHOICES = ['expressway', 'highway', 'coastal', 'ghat', 'desert', 'snow', 'village', 'city'].filter((k) => ROAD_TYPES[k]);
