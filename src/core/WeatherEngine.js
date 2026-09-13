import { cachedFetch } from '../utils/api.js';

export class WeatherEngine {
  async getWeatherAt(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,cloud_cover,wind_speed_10m`;
    const data = await cachedFetch(`weather_${lat.toFixed(1)}_${lon.toFixed(1)}`, url, 'weather', (response) => response.json());
    return data.current;
  }
}
