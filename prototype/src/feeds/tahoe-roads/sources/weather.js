// National Weather Service: official alerts, and the forecast at each summit.
export function parseAlerts(text) {
  return JSON.parse(text).features.map(({ id, properties: p }) => ({
    id, event: p.event, starts: p.onset ?? p.effective, ends: p.ends ?? p.expires,
    description: p.description?.replace(/\s+/g, " ") ?? "",
  }));
}

export function parseForecast(text) {
  const { updateTime, periods } = JSON.parse(text).properties;
  return { as_of: updateTime, periods: periods.slice(0, 4).map((p) => ({ name: p.name, text: p.detailedForecast })) };
}
