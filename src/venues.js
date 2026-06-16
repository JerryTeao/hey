// Pizzerias and late-night food spots within close range of the Pentagon
// (Arlington / Pentagon City / Crystal City, VA). Coordinates are approximate
// real-world locations. `placeId` is used by the Google Places provider; the
// simulation provider only needs the metadata.
//
// `weight` reflects how strongly a venue is treated as a Pentagon signal:
// the closest / most-frequented-by-staff spots count more in the aggregate.

export const PENTAGON = {
  name: 'The Pentagon',
  lat: 38.87132,
  lng: -77.05612,
};

export const VENUES = [
  {
    id: 'we-the-pizza',
    name: 'We, The Pizza',
    address: '2100 Crystal Dr, Arlington, VA',
    lat: 38.8556,
    lng: -77.0497,
    placeId: '',
    weight: 1.3,
  },
  {
    id: 'dominos-pentagon-city',
    name: "Domino's Pizza — Pentagon City",
    address: '1300 S Fern St, Arlington, VA',
    lat: 38.8623,
    lng: -77.0588,
    placeId: '',
    weight: 1.2,
  },
  {
    id: 'extreme-pizza',
    name: 'Extreme Pizza',
    address: '1419 S Fern St, Arlington, VA',
    lat: 38.8609,
    lng: -77.0585,
    placeId: '',
    weight: 1.1,
  },
  {
    id: 'district-pizza-palace',
    name: 'District Pizza Palace',
    address: '2325 S Eads St, Arlington, VA',
    lat: 38.8528,
    lng: -77.0533,
    placeId: '',
    weight: 1.0,
  },
  {
    id: 'wiseguy-pizza',
    name: 'Wiseguy Pizza',
    address: '1735 N Lynn St, Arlington, VA',
    lat: 38.8961,
    lng: -77.0717,
    placeId: '',
    weight: 0.8,
  },
  {
    id: 'pizza-hut-columbia-pike',
    name: 'Pizza Hut — Columbia Pike',
    address: '2503 Columbia Pike, Arlington, VA',
    lat: 38.8631,
    lng: -77.0856,
    placeId: '',
    weight: 0.9,
  },
  {
    id: 'and-pizza-pentagon-row',
    name: '&pizza — Pentagon Row',
    address: '1101 S Joyce St, Arlington, VA',
    lat: 38.8627,
    lng: -77.0598,
    placeId: '',
    weight: 1.15,
  },
  {
    id: 'papa-johns-crystal-city',
    name: "Papa John's — Crystal City",
    address: '2300 Crystal Dr, Arlington, VA',
    lat: 38.8533,
    lng: -77.0489,
    placeId: '',
    weight: 1.0,
  },
];

// Haversine distance in km — used to show how close each venue is to the Pentagon.
export function distanceKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
