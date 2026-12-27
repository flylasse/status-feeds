// Everything specific to the two roads. Caltrans District 3 covers both of them
// from the valley to the Nevada line, so no other district is needed.
export const SIGNS_URL = "https://cwwp2.dot.ca.gov/data/d3/cc/ccStatusD03.json";
export const CHP_URL = "https://media.chp.ca.gov/sa_xml/sa.xml";
export const textUrl = (number) => `https://roads.dot.ca.gov/?roadnumber=${number}`;

export const ROADS = [
  {
    key: "i80", name: "I-80", number: "80", signRoute: "I-80", textHeading: "I 80",
    eastEnd: "Nevada state line", westEnd: "Applegate",
    mention: /\bI-?\s?80\b|\b(?:EB|WB)\s?80\b|\^\s?80\b/i,
    forecast: { place: "Donner Summit", url: "https://api.weather.gov/gridpoints/STO/88,93/forecast" },
  },
  {
    key: "us50", name: "US-50", number: "50", signRoute: "US-50", textHeading: "US 50",
    eastEnd: "Meyers", westEnd: "Placerville",
    mention: /\bUS-?\s?50\b|\b(?:EB|WB)\s?50\b|\^\s?50\b/i,
    forecast: { place: "Echo Summit", url: "https://api.weather.gov/gridpoints/STO/94,69/forecast" },
  },
];
export const DIRECTIONS = ["eastbound", "westbound"];

// NWS zones that hold Donner Summit (CAZ133), Echo Summit (CAZ136) and the lake (CAZ072).
export const ALERTS_URL = "https://api.weather.gov/alerts/active?zone=CAZ133,CAZ136,CAZ072";

export const X_ACCOUNTS = ["CHP_Truckee", "CHPSouthLake", "CaltransDist3", "TahoeWeather"];
export const X_KEEP_HOURS = 12;

export const STALE_MINUTES = 20; // readers should gray the widget out
export const SIGNS_LOST_MINUTES = 60; // after this the last known signs are dropped
export const MINOR_CHANGE_WAIT_MINUTES = 15; // new CHP or X items alone wait this long for Claude
