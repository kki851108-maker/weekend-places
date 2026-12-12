"use strict";

const regionPicker = document.querySelector("#regions");
const regionButtons = document.querySelector("#region-buttons");
const resultsTitle = document.querySelector("#results-title");
const resultsAnnouncement = document.querySelector("#results-announcement");
const placeCount = document.querySelector("#place-count");
const placesMessage = document.querySelector("#places-message");
const placeList = document.querySelector("#place-list");
const cardTemplate = document.querySelector("#place-card");
const placeMap = new PlaceMap((index) => selectPlace(index, false));

async function loadPlaces() {
  // Browsers restrict fetch() when index.html is opened from disk.
  if (window.location.protocol === "file:") {
    return JSON.parse(document.querySelector("#local-places").textContent);
  }

  const response = await fetch("data/places.json");
  if (!response.ok) {
    throw new Error("Could not load data/places.json");
  }

  return response.json();
}

function createCard(place, index) {
  const card = cardTemplate.content.cloneNode(true);
  const number = card.querySelector(".place-number");
  const mapButton = card.querySelector(".place-map-button");
  const mapped = hasCoordinates(place);
  number.hidden = !mapped;
  number.textContent = String(index + 1);
  mapButton.hidden = !mapped;
  mapButton.dataset.placeIndex = index;
  mapButton.setAttribute("aria-label", place.name + " 지도에서 보기");
  mapButton.setAttribute("aria-pressed", "false");
  mapButton.addEventListener("click", () => selectPlace(index, true));
  card.querySelector(".place-kind").textContent = place.kind;
  card.querySelector("h3").textContent = place.name;
  card.querySelector("p").textContent = place.desc;

  const sourceLink = card.querySelector(".place-link");
  let sourceUrl;
  try {
    sourceUrl = new URL(place.source);
  } catch {
    sourceLink.remove();
    return card;
  }

  if (sourceUrl.protocol === "https:" || sourceUrl.protocol === "http:") {
    sourceLink.href = sourceUrl.href;
    sourceLink.setAttribute("aria-label", place.name + " 공식 출처 (새 탭)");
  } else {
    sourceLink.remove();
  }

  return card;
}

function selectPlace(index, fromCard) {
  const activeButton = placeList.querySelector('[data-place-index="' + index + '"]');
  if (!activeButton) {
    return;
  }

  for (const button of placeList.querySelectorAll(".place-map-button")) {
    const active = button === activeButton;
    button.setAttribute("aria-pressed", String(active));
    button.closest(".place-card").classList.toggle("is-selected", active);
  }

  placeMap.select(index, fromCard);

  if (fromCard) {
    placeMap.panel.scrollIntoView({ block: "nearest" });
  } else {
    activeButton.closest(".place-card").scrollIntoView({ block: "nearest" });
  }
}

function showRegion(region, places) {
  const matches = places.filter((place) => place.region === region);
  for (const button of regionButtons.children) {
    button.setAttribute("aria-pressed", String(button.textContent === region));
  }

  resultsTitle.textContent = region + "에서 가 볼 곳";
  placeCount.textContent = matches.length + "곳";
  placeCount.hidden = false;
  placesMessage.textContent = region + "에 등록된 장소가 아직 없어요.";
  placesMessage.hidden = matches.length > 0;
  placeList.replaceChildren(...matches.map(createCard));
  placeMap.showRegion(region, matches);

  resultsAnnouncement.textContent = matches.length > 0
    ? region + " 장소 " + matches.length + "곳"
    : placesMessage.textContent;
}

async function init() {
  try {
    const { regions, places } = await loadPlaces();
    for (const region of regions) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = region;
      button.addEventListener("click", () => showRegion(region, places));
      regionButtons.append(button);
    }

    const firstRegion = regions[0];
    if (firstRegion) {
      regionPicker.hidden = false;
      showRegion(firstRegion, places);
    } else {
      placesMessage.textContent = "등록된 지역이 아직 없어요.";
    }
  } catch {
    placesMessage.textContent = "장소를 불러오지 못했어요. 페이지를 새로고침해 주세요.";
    resultsAnnouncement.textContent = placesMessage.textContent;
  }
}

init();
