document.addEventListener("DOMContentLoaded", async () => {
  const statusDot = document.getElementById("statusDot");
  const statusText = document.getElementById("statusText");

  const result = await chrome.storage.local.get(["imageDataEnabled"]);
  const isEnabled = result.imageDataEnabled !== false;

  if (isEnabled) {
    statusDot.className = "status-dot";
    statusText.textContent = "Extension is enabled";
  } else {
    statusDot.className = "status-dot disabled";
    statusText.textContent = "Extension is disabled";
  }
});
