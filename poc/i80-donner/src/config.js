// Configuration and defaults for the standalone I-80 Donner Pass POC.
// Every time, count, or limit chosen by status-feeds is read from env with a default.

export const SOURCES = {
  caltransSigns: "https://cwwp2.dot.ca.gov/data/d3/cc/ccStatusD03.json",
  caltransCms: "https://cwwp2.dot.ca.gov/data/d3/cms/cmsStatusD03.json",
  caltransLcs: "https://cwwp2.dot.ca.gov/data/d3/lcs/lcsStatusD03.json",
  caltransRoadText: "https://roads.dot.ca.gov/?roadnumber=80",
  chpCad: "https://media.chp.ca.gov/sa_xml/sa.xml",
  nwsAlerts: "https://api.weather.gov/alerts/active?zone=CAZ133,CAZ072,NVZ002",
  nwsForecastSummit: "https://api.weather.gov/gridpoints/STO/87,93/forecast",
  nwsForecastTruckee: "https://api.weather.gov/gridpoints/REV/31,100/forecast",
  nwsGridpointsSummit: "https://api.weather.gov/gridpoints/STO/87,93",
  nwsAfdListSto: "https://api.weather.gov/products/types/AFD/locations/STO",
  nwsAfdListRev: "https://api.weather.gov/products/types/AFD/locations/REV",
  cdecSnow: (start, end) =>
    `https://cdec.water.ca.gov/dynamicapp/req/JSONDataServlet?Stations=CSL,BLC&SensorNums=18,3&dur_code=H&Start=${start}&End=${end}`,
};

export const CORRIDOR = {
  route: "I-80",
  eastEnd: "Nevada state line",
  westEnd: "Applegate",
  summitElevationFt: 7056, // Donner Summit I-80 highway crest (approx 7,056 ft / 2,151 m)
  cmsMinMilepost: 110, // Fallback when longitude is absent
  cmsMinLon: -121.16, // West edge: 003 - Gilardi Rd (Auburn foothills, excludes Rocklin Rd valley sign)
  cmsMaxLon: -119.99, // East edge: California/Nevada state line
  minLon: -121.09, // East of Auburn / valley floor
  maxLon: -119.99, // California/Nevada state line near Verdi/Floriston
  chpCenters: ["TKCC", "SACC"],
  chpAreas: ["Truckee", "Gold Run", "Auburn"],
  i80Mention: /\bI-?\s?80\b|\b(?:EB|WB)\s?80\b|\^\s?80\b|\bHWY\s*80\b/i,
  mountainPlaces:
    /\b(applegate|colfax|gold run|dutch flat|alta|baxter|blue canyon|emigrant gap|nyack|yuba gap|cisco|rainbow|kingvale|soda springs|donner|norden|boreal|castle peak|truckee|glenshire|hirschdale|boc[ao]|floriston|verdi|stateline|nevada line)\b/i,
  counties: ["Placer", "Nevada", "Sierra"],
};

// Optional X accounts relevant to I-80 Donner Pass only.
// Excluded from I-80: CaltransDist10 (SR-4/88/108), CHPSouthLake & CHPPlacerville (US-50),
// NWSSacramento & NWSReno (covered free via api.weather.gov), OpenSnow (paywalled, C-006).
export const X_ACCOUNTS = [
  "TahoeWeather",
  "CaltransDist3",
  "CHP_Truckee",
  "CHPAuburn",
  "PlacerSheriff",
];

export const WORST_FIRST = [
  "CLOSED",
  "HELD",
  "ESCORT",
  "CHECK",
  "UNKNOWN",
  "CHAINS",
  "METERED",
  "OPEN",
];

export function readSettings(env = {}) {
  const num = (key, fallback) => {
    const v = env[key];
    return v === undefined || v === "" ? fallback : Number(v);
  };
  return {
    staleMinutes: num("STALE_MINUTES", 20),
    keepMinutes: num("KEEP_MINUTES", 60),
    historyWindowHours: num("HISTORY_WINDOW_HOURS", 48),
    travelTimeChangeMinutes: num("TRAVEL_TIME_CHANGE_MINUTES", 10),
    modelPauseMinutes: num("MODEL_PAUSE_MINUTES", 15),
    claudeMaxCallsPerDay: num("CLAUDE_MAX_CALLS_PER_DAY", 20),
    claudeModel: env.CLAUDE_MODEL || "claude-haiku-5-5",
    xMaxPostsPerDay: num("X_MAX_POSTS_PER_DAY", 25),
    xCheckIntervalMinutes: num("X_CHECK_INTERVAL_MINUTES", 30),
    requestTimeoutMs: num("REQUEST_TIMEOUT_MS", 15000),
    headlineMaxChars: num("HEADLINE_MAX_CHARS", 65),
    summaryMaxChars: num("SUMMARY_MAX_CHARS", 380),
    commentaryNowMaxChars: num("COMMENTARY_NOW_MAX_CHARS", 130),
    commentaryPastMaxChars: num("COMMENTARY_PAST_MAX_CHARS", 130),
    commentaryOutlookMaxChars: num("COMMENTARY_OUTLOOK_MAX_CHARS", 150),
  };
}
