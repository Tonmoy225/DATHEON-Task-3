// Optional: paste your key here so visitors can use the live site.
// A key in a public repository is visible to everyone, so use a free-plan key only.
const API_KEY = "8cd6786a20c25172261df67606f978bf";

const $ = id => document.getElementById(id);
let latestRequest = 0;

function readStore(name) {
  try { return localStorage.getItem(name); } catch { return null; }
}
function writeStore(name, value) {
  try { localStorage.setItem(name, value); } catch {}
}

let key = API_KEY || readStore("weather-key") || "";
$("keyForm").hidden = Boolean(key);

function icon(code, isNight) {
  if (code < 300) return "⛈️";
  if (code < 600) return "🌧️";
  if (code < 700) return "❄️";
  if (code < 800) return "🌫️";
  if (code === 800) return isNight ? "🌙" : "☀️";
  return code < 803 && !isNight ? "⛅" : "☁️";
}

function sky(code, isNight) {
  if (isNight) return "night";
  if (code < 700) return "rain";
  return code === 800 ? "clear" : "clouds";
}

async function getData(type, city) {
  const url = `https://api.openweathermap.org/data/2.5/${type}?q=${encodeURIComponent(city)}&units=metric&appid=${encodeURIComponent(key)}`;
  const response = await fetch(url);
  if (response.status === 404) throw new Error("City not found. Check the spelling and try again.");
  if (response.status === 401) {
    $("keyForm").hidden = false;
    throw new Error("API key rejected. New keys can take a few hours to activate.");
  }
  if (response.status === 429) throw new Error("Too many requests. Wait a minute and try again.");
  if (!response.ok) throw new Error("The weather service is unavailable. Try again later.");
  return response.json();
}

// Shift a timestamp into the searched city's local time (read it as UTC).
const local = (seconds, offset) => new Date((seconds + offset) * 1000);
const format = (date, options) => date.toLocaleString("en-GB", { timeZone: "UTC", ...options });

function showCurrent(data) {
  const { main, wind, weather, sys, dt, timezone } = data;
  const isNight = weather[0].icon.endsWith("n");
  document.body.dataset.sky = sky(weather[0].id, isNight);
  $("place").textContent = `${data.name}, ${sys.country}`;
  $("time").textContent = "Updated " + format(local(dt, timezone), { weekday: "long", hour: "2-digit", minute: "2-digit" }) + " local time";
  $("temp").textContent = Math.round(main.temp) + "°C";
  $("condition").textContent = weather[0].description;
  $("icon").textContent = icon(weather[0].id, isNight);
  const metrics = [
    ["Feels like", Math.round(main.feels_like) + "°C"],
    ["Humidity", main.humidity + "%"],
    ["Wind", Math.round(wind.speed * 3.6) + " km/h"],
    ["Pressure", main.pressure + " hPa"]
  ];
  $("metrics").innerHTML = metrics.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("");
}

function showForecast({ list, city }) {
  const days = {};
  list.forEach(item => {
    const date = local(item.dt, city.timezone).toISOString().slice(0, 10);
    (days[date] ||= []).push(item);
  });
  $("forecast").innerHTML = Object.entries(days).slice(0, 5).map(([date, items]) => {
    // Use the reading closest to local midday for the icon.
    const distance = i => Math.abs(local(i.dt, city.timezone).getUTCHours() - 12);
    const midday = items.reduce((a, b) => distance(b) < distance(a) ? b : a);
    const temps = items.map(i => i.main.temp);
    return `<article class="day"><strong>${format(new Date(date), { weekday: "short", day: "numeric" })}</strong>
      <span title="${midday.weather[0].main}">${icon(midday.weather[0].id, false)}</span>
      ${Math.round(Math.max(...temps))}° / ${Math.round(Math.min(...temps))}°</article>`;
  }).join("");
}

async function search(city) {
  if (!key) { $("status").textContent = "Add your API key first."; return; }
  const request = ++latestRequest;
  $("spinner").hidden = false;
  $("result").hidden = true;
  $("status").textContent = "";
  try {
    const [current, forecast] = await Promise.all([getData("weather", city), getData("forecast", city)]);
    if (request !== latestRequest) return;
    showCurrent(current);
    showForecast(forecast);
    $("result").hidden = false;
    writeStore("weather-city", city);
  } catch (error) {
    if (request !== latestRequest) return;
    document.body.dataset.sky = "default";
    $("status").textContent = error instanceof TypeError ? "No connection. Check your internet and try again." : error.message;
  } finally {
    if (request === latestRequest) $("spinner").hidden = true;
  }
}

$("search").onsubmit = e => {
  e.preventDefault();
  const city = $("city").value.trim();
  if (city) search(city);
};
$("keyForm").onsubmit = e => {
  e.preventDefault();
  key = $("key").value.trim();
  writeStore("weather-key", key);
  $("keyForm").hidden = true;
  search($("city").value.trim() || "Dhaka");
};

if (key) search(readStore("weather-city") || "Dhaka");
