// Stand-in album and a generic sample reading for demo mode.
// The photos are original drawings in public/photos. Nothing here is fetched.

export const DEMO_PHOTOS = [
  { id: "cabin", width: 900, height: 1600 },
  { id: "orchard", width: 1180, height: 1000 },
  { id: "harbor", width: 1180, height: 1000 },
  { id: "meadow", width: 1920, height: 1080 },
  { id: "door", width: 900, height: 1200 },
  { id: "lane", width: 900, height: 1200 },
  { id: "dunes", width: 2400, height: 1200 },
  { id: "ridge", width: 1920, height: 1080 },
];

export const DEMO_ALBUM = {
  id: "demo",
  name: "Stand-in photos",
  count: DEMO_PHOTOS.length,
};

export const DEMO_READING = {
  indoor: 72,
  now: {
    temperature: 64,
    condition: "partlycloudy",
    label: "Partly cloudy",
    feelsLike: 62,
    humidity: 40,
    wind: "5 mph N",
  },
  sunset: "6:15 PM",
  moon: "Waxing gibbous",
  forecast: [
    { name: "Today", precip: 10, high: 66, low: 50, condition: "partlycloudy" },
    { name: "Tue", precip: 20, high: 67, low: 51, condition: "cloudy" },
    { name: "Wed", precip: 0, high: 70, low: 48, condition: "sunny" },
    { name: "Thu", precip: 30, high: 65, low: 49, condition: "rainy" },
    { name: "Fri", precip: 5, high: 69, low: 47, condition: "sunny" },
  ],
  stale: false,
};
