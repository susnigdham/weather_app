# Atmos — Weather dashboard

A refined, responsive version of the original Weather App by Susnigdha Mondal. Built with vanilla HTML, CSS and JavaScript; no build tools or API key required for personal/non-commercial use.

## Run locally

```sh
python3 -m http.server 8000
```

Open http://localhost:8000, or deploy the repository root using GitHub Pages (HTTPS). Geolocation and PWA installation require a secure context (HTTPS or localhost).

## Features

- Current weather, 24-hour temperature/rain chart and 7-day forecast.
- City autocomplete, GPS location, saved cities and recent searches.
- Temperature/wind units, persistent light/dark theme and weather-aware hero.
- Humidity, pressure, gusts, visibility, UV, dew point and precipitation.
- Modeled US AQI with PM2.5, PM10 and ozone when available.
- Sunrise, sunset, daylight and an external Windy map link.
- Automatic refresh while open, explicit errors, cached last forecasts and installable offline app shell.
- Thunderstorm forecast notice when relevant (not an official alert).

## Data and limitations

Forecasts and geocoding: [Open-Meteo](https://open-meteo.com/en/docs), with air quality from [CAMS via Open-Meteo](https://open-meteo.com/en/docs/air-quality-api). Free endpoints are for non-commercial use subject to provider terms and limits. Current conditions are model-derived, not live station measurements. Actual severe-weather alerts should be obtained from local authorities. Maps open externally; radar and moon phase are not integrated. Cached weather is explicitly labeled when live refresh fails. Local preferences, saved GPS coordinates and cached weather remain in local browser storage; selected coordinates are sent to data providers for forecasts. Clear site data to remove these records.

The original OpenWeather key is no longer needed. If it is still active, rotate/revoke it in the provider dashboard because removing it from current source does not remove it from Git history.

## Tests

Run `node tests/smoke.cjs` to exercise the main interactions using mocked responses.
