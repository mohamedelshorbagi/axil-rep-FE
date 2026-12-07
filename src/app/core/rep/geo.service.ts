import { Injectable } from '@angular/core';

export interface Position { latitude: number; longitude: number; accuracyM: number | null }

/** The browser's position. The server measures the distance to the clinic and decides whether it is inside the zone. */
@Injectable({ providedIn: 'root' })
export class GeoService {
  current(): Promise<Position> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('unsupported'));
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({
          latitude: Number(p.coords.latitude.toFixed(6)), longitude: Number(p.coords.longitude.toFixed(6)),
          accuracyM: Number.isFinite(p.coords.accuracy) ? Math.min(Math.round(p.coords.accuracy), 99_999) : null,
        }),
        (e) => reject(e),
        { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
      );
    });
  }
}
