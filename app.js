const locationBtn = document.getElementById("locationBtn");
const networkSelect = document.getElementById("networkSelect");
const locationText = document.getElementById("locationText");
const signalText = document.getElementById("signalText");
const signalBar = document.getElementById("signalBar");
const signalState = document.getElementById("signalState");

const networkProfiles = {
  "5g": { label: "5G", base: 88 },
  "4g": { label: "4G LTE", base: 76 },
  "3g": { label: "3G", base: 56 },
  "2g": { label: "2G", base: 34 },
};

let currentCoords = { latitude: 0, longitude: 0 };
let liveSignalTimer = null;
let locationWatchId = null;
let fallbackDrift = { lat: 0.012, lon: -0.009 };

// Sample cell towers (name, lat, lon, power)
const towers = [
  { name: "Tower NYC", latitude: 40.7128, longitude: -74.0060, power: 14 },
  { name: "Tower London", latitude: 51.5074, longitude: -0.1278, power: 13 },
  { name: "Tower Tokyo", latitude: 35.6895, longitude: 139.6917, power: 15 },
  { name: "Tower Lagos", latitude: 6.5244, longitude: 3.3792, power: 12 },
  { name: "Tower São Paulo", latitude: -23.5505, longitude: -46.6333, power: 13 },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatCoords({ latitude, longitude }) {
  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}

function getNetworkProfile() {
  return networkProfiles[networkSelect.value] ?? networkProfiles["4g"];
}

function computeSignalStrength(latitude, longitude, base) {
  // Find nearest tower
  const nearest = findNearestTower(latitude, longitude);

  // Distance attenuation (simple empirical model)
  const dKm = nearest.distanceKm;
  // path loss approximation (larger distance -> higher loss)
  const pathLoss = 20 * Math.log10(dKm + 0.1) * 1.6;

  // Environment penalty (simulates urban density / obstructions)
  const envNoise = (Math.abs(Math.sin(latitude * 0.07)) + Math.abs(Math.cos(longitude * 0.05))) * 4;

  // Small random jitter to simulate fluctuations
  const jitter = (Math.random() - 0.5) * 6;

  let strength = base + nearest.tower.power - pathLoss - envNoise + jitter;
  return Math.round(clamp(strength, 1, 100));
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371; // Earth's radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function findNearestTower(lat, lon) {
  let best = null;
  for (const t of towers) {
    const d = haversineKm(lat, lon, t.latitude, t.longitude);
    if (!best || d < best.distanceKm) best = { tower: t, distanceKm: d };
  }
  return best;
}

function signalDescriptor(strength) {
  if (strength >= 80) return "Excellent";
  if (strength >= 60) return "Good";
  if (strength >= 40) return "Fair";
  return "Weak";
}

function renderSignal() {
  const profile = getNetworkProfile();
  const strength = computeSignalStrength(currentCoords.latitude, currentCoords.longitude, profile.base);
  const nearest = findNearestTower(currentCoords.latitude, currentCoords.longitude);

  locationText.textContent = formatCoords(currentCoords);
  signalText.textContent = `${strength}%`;
  signalBar.style.width = `${strength}%`;
  signalState.textContent = `${profile.label} signal is ${signalDescriptor(strength)} at this location.`;

  // Update tower info if available
  const towerTextEl = document.getElementById("towerText");
  const distanceTextEl = document.getElementById("distanceText");
  if (nearest && towerTextEl && distanceTextEl) {
    towerTextEl.textContent = `${nearest.tower.name} (${nearest.tower.latitude.toFixed(2)}, ${nearest.tower.longitude.toFixed(2)})`;
    distanceTextEl.textContent = `${nearest.distanceKm.toFixed(2)} km`;
  }
}

function startLiveUpdates(step = null) {
  if (liveSignalTimer) {
    clearInterval(liveSignalTimer);
  }

  liveSignalTimer = setInterval(() => {
    if (typeof step === "function") {
      step();
    }
    renderSignal();
  }, 2000);
}

function stopLocationWatch() {
  if (locationWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(locationWatchId);
  }
  locationWatchId = null;
}

function useFallbackLocation() {
  stopLocationWatch();
  currentCoords = {
    latitude: (Math.random() * 180) - 90,
    longitude: (Math.random() * 360) - 180,
  };
  renderSignal();
  signalState.textContent = "Showing a simulated live location and signal.";
  startLiveUpdates(() => {
    currentCoords.latitude = clamp(currentCoords.latitude + fallbackDrift.lat, -90, 90);
    currentCoords.longitude = clamp(currentCoords.longitude + fallbackDrift.lon, -180, 180);

    if (Math.abs(currentCoords.latitude) >= 90 || Math.abs(currentCoords.longitude) >= 180) {
      fallbackDrift.lat *= -1;
      fallbackDrift.lon *= -1;
    }
  });
}

function useBrowserLocation() {
  if (!navigator.geolocation) {
    signalState.textContent = "Geolocation is not available in this browser.";
    useFallbackLocation();
    return;
  }

  signalState.textContent = "Getting your location...";
  stopLocationWatch();
  locationWatchId = navigator.geolocation.watchPosition(
    (position) => {
      currentCoords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      renderSignal();
      signalState.textContent = "Live location tracking is on.";
      startLiveUpdates();
    },
    () => {
      signalState.textContent = "Location access was denied. Showing a simulated location instead.";
      useFallbackLocation();
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 5000 }
  );
}

locationBtn.addEventListener("click", useBrowserLocation);
networkSelect.addEventListener("change", renderSignal);

useBrowserLocation();
