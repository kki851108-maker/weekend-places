"use strict";

const mapLibreAssets = "https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl";
const basemapStyle = "https://tiles.openfreemap.org/styles/positron";

function hasCoordinates(place) {
  const { lat, lng } = place.location ?? {};
  return Number.isFinite(lat) && Math.abs(lat) <= 85 &&
    Number.isFinite(lng) && Math.abs(lng) <= 180;
}

function loadMapAsset(element) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(fail, 8000);
    element.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    element.onerror = fail;
    document.head.append(element);

    function fail() {
      clearTimeout(timer);
      element.remove();
      reject(new Error("Map asset could not load"));
    }
  });
}

class PlaceMap {
  constructor(onSelect) {
    this.panel = document.querySelector("#map-panel");
    this.surface = document.querySelector("#map-surface");
    this.positionMap = document.querySelector("#position-map");
    this.note = document.querySelector("#map-note");
    this.selection = document.querySelector("#map-selection");
    this.overviewButton = document.querySelector("#map-overview");
    this.entries = [];
    this.onSelect = onSelect;
    this.overviewButton.addEventListener("click", () => this.fitRegion(this.map));
    new ResizeObserver(() => this.layoutPositions()).observe(this.positionMap);
  }

  showRegion(region, places) {
    const mapLabel = region + " 장소 지도";
    this.positionMap.setAttribute("aria-label", mapLabel);
    this.surface.setAttribute("aria-label", mapLabel);
    this.map?.getCanvas().setAttribute("aria-label", mapLabel);
    this.selection.hidden = true;

    for (const entry of this.entries) {
      entry.marker?.remove();
    }
    this.positionMap.replaceChildren();
    this.entries = places.flatMap((place, index) => hasCoordinates(place)
      ? [{ place, index, point: [place.location.lng, place.location.lat], pin: this.createPin(place, index) }]
      : []);
    this.panel.hidden = this.entries.length === 0;
    if (this.panel.hidden) {
      return;
    }

    if (this.map) {
      this.showOnlinePins();
      return;
    }

    this.positionMap.append(...this.entries.map((entry) => entry.pin));
    this.layoutPositions();
    if (!this.started) {
      this.started = true;
      this.note.hidden = false;
      this.note.textContent = "배경 지도를 불러오는 중이에요.";
      void this.startOnlineMap();
    }
  }

  createPin(place, index) {
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "map-marker";
    pin.textContent = String(index + 1);
    pin.title = place.name;
    pin.setAttribute("aria-label", place.name + " 지도 위치");
    pin.setAttribute("aria-pressed", "false");
    pin.addEventListener("click", () => this.onSelect(index));
    return pin;
  }

  layoutPositions() {
    const { clientWidth: width, clientHeight: height } = this.positionMap;
    if (!width || !height || this.entries.length === 0) {
      return;
    }

    // Project to a north-up Mercator grid when street tiles are unavailable.
    const points = this.entries.map(({ point: [lng, lat] }) => [
      lng,
      Math.asinh(Math.tan(lat * Math.PI / 180)) * 180 / Math.PI
    ]);
    const east = Math.max(...points.map(([x]) => x));
    const west = Math.min(...points.map(([x]) => x));
    const north = Math.max(...points.map(([, y]) => y));
    const south = Math.min(...points.map(([, y]) => y));
    const unitsPerPixel = Math.max((east - west) / (width - 76), (north - south) / (height - 80), 0.00001);

    this.entries.forEach(({ pin }, index) => {
      const [x, y] = points[index];
      pin.style.left = width / 2 + (x - (east + west) / 2) / unitsPerPixel + "px";
      pin.style.top = height / 2 - (y - (north + south) / 2) / unitsPerPixel + "px";
    });
  }

  async startOnlineMap() {
    let map;
    try {
      const script = document.createElement("script");
      script.src = mapLibreAssets + ".js";
      const stylesheet = document.createElement("link");
      stylesheet.rel = "stylesheet";
      stylesheet.href = mapLibreAssets + ".css";
      await Promise.all([loadMapAsset(script), loadMapAsset(stylesheet)]);

      this.library = window.maplibregl;
      map = new this.library.Map({
        container: this.surface,
        style: basemapStyle,
        center: this.entries[0]?.point ?? [127.5, 36.5],
        zoom: 10,
        maxZoom: 18,
        scrollZoom: false,
        dragRotate: false,
        pitchWithRotate: false
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new this.library.NavigationControl({ showCompass: false }), "top-right");
      this.fitRegion(map);

      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Basemap did not load")), 12000);
        map.once("load", () => {
          clearTimeout(timer);
          resolve();
        });
      });

      this.map = map;
      this.surface.classList.add("is-ready");
      this.surface.removeAttribute("aria-hidden");
      this.surface.inert = false;
      this.note.hidden = true;
      this.overviewButton.hidden = false;
      this.showOnlinePins();
    } catch {
      map?.remove();
      this.note.textContent = "배경 지도 없이 장소 위치를 표시하고 있어요.";
    }
  }

  showOnlinePins() {
    const focusedPin = document.activeElement;
    for (const entry of this.entries) {
      entry.pin.style.removeProperty("left");
      entry.pin.style.removeProperty("top");
      entry.marker = new this.library.Marker({ element: entry.pin })
        .setLngLat(entry.point)
        .addTo(this.map);
      if (entry.pin === focusedPin) {
        entry.pin.focus({ preventScroll: true });
      }
    }
    this.positionMap.hidden = true;
    this.map.getCanvas().setAttribute("aria-label", this.surface.getAttribute("aria-label"));
    this.map.resize();
    this.fitRegion(this.map);
  }

  fitRegion(map) {
    if (!map || this.entries.length === 0) {
      return;
    }

    const bounds = new this.library.LngLatBounds();
    for (const { point } of this.entries) {
      bounds.extend(point);
    }
    map.fitBounds(bounds, { padding: 52, maxZoom: 13, duration: 0 });
  }

  select(index, focusOnMap) {
    for (const entry of this.entries) {
      const active = entry.index === index;
      entry.pin.setAttribute("aria-pressed", String(active));
      if (active) {
        this.selection.textContent = entry.place.name + " 위치";
        this.selection.hidden = false;
        if (focusOnMap && this.map) {
          this.keepPinInView(entry.point);
        }
      }
    }
  }

  keepPinInView(point) {
    const { x, y } = this.map.project(point);
    const { clientWidth, clientHeight } = this.surface;
    const edge = 26;
    if (x < edge || x > clientWidth - edge || y < edge || y > clientHeight - edge) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.map.easeTo({ center: point, duration: reduceMotion ? 0 : 260 });
    }
  }
}
