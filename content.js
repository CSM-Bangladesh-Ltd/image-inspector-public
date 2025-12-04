class ImageInspector {
  constructor() {
    this.isEnabled = false;
    this.currentPopup = null;
    this.toggleButton = null;
    this.hoverTimeout = null;
    this.hideTimeout = null;
    this.currentImage = null;
    this.imageCache = new Map();
    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.buttonStartX = 0;
    this.buttonStartY = 0;
    this.isCardDragging = false;
    this.cardDragStartX = 0;
    this.cardDragStartY = 0;
    this.cardStartX = 0;
    this.cardStartY = 0;
    this.cardWidth = 0;
    this.cardHeight = 0;
    this.resizeHandler = null;
    this.boundHandleMouseOver = null;
    this.boundHandleMouseOut = null;
    this.buttonWidth = 0;
    this.buttonHeight = 0;
    this.rafId = null;
    this.hasDragged = false;
    this.originalTitle = null;
    this.init();
  }

  async init() {
    this.injectStyles();

    if (document.body) {
      await this.createToggleButton(null);
      this.attachImageListeners();
    } else {
      const bodyObserver = new MutationObserver(() => {
        if (document.body) {
          bodyObserver.disconnect();
          this.createToggleButton(null);
          this.attachImageListeners();
        }
      });
      bodyObserver.observe(document.documentElement, { childList: true });
    }

    const result = await chrome.storage.local.get([
      "imageDataEnabled",
      "toggleButtonPosition",
    ]);
    this.isEnabled = result.imageDataEnabled !== false;

    if (this.toggleButton) {
      this.updateToggleButtonState(result.toggleButtonPosition);
      setTimeout(() => {
        this.adjustToggleButtonPosition();
      }, 100);
    }
  }

  injectStyles() {
    if (document.getElementById("fetch-image-data-styles")) return;

    const fontAwesome = document.createElement("link");
    fontAwesome.id = "fontawesome-css";
    fontAwesome.rel = "stylesheet";
    fontAwesome.href =
      "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css";
    document.head.appendChild(fontAwesome);
  }

  async createToggleButton(savedPosition) {
    if (!document.body) return;

    const existingButton = document.getElementById("fetch-image-data-toggle");
    if (existingButton) {
      existingButton.remove();
    }

    this.toggleButton = document.createElement("div");
    this.toggleButton.id = "fetch-image-data-toggle";
    this.toggleButton.innerHTML = `
      <div class="toggle-switch ${this.isEnabled ? "enabled" : "disabled"}">
        <div class="toggle-slider">
          <i class="fas fa-${
            this.isEnabled ? "image" : "times"
          } toggle-icon"></i>
        </div>
      </div>
    `;

    if (savedPosition) {
      if (
        savedPosition.right !== undefined &&
        savedPosition.bottom !== undefined
      ) {
        this.toggleButton.style.right = `${savedPosition.right}px`;
        this.toggleButton.style.bottom = `${savedPosition.bottom}px`;
        this.toggleButton.style.left = "auto";
        this.toggleButton.style.top = "auto";
      } else if (
        savedPosition.left !== undefined &&
        savedPosition.top !== undefined
      ) {
      this.toggleButton.style.left = `${savedPosition.left}px`;
      this.toggleButton.style.top = `${savedPosition.top}px`;
      this.toggleButton.style.right = "auto";
      this.toggleButton.style.bottom = "auto";
      }
    }

    document.body.appendChild(this.toggleButton);
    this.setupDragFunctionality();
    this.setupResizeHandler();

    this.toggleButton.addEventListener("click", (e) => {
      if (this.hasDragged) {
        e.preventDefault();
        e.stopPropagation();
        this.hasDragged = false;
        return;
      }
      if (!this.isDragging) {
        this.toggleExtension();
      }
    });
  }

  setupResizeHandler() {
    if (this.resizeHandler) {
      window.removeEventListener("resize", this.resizeHandler);
    }

    let resizeTimeout;
    this.resizeHandler = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        this.adjustToggleButtonPosition();
      }, 100);
    };

    window.addEventListener("resize", this.resizeHandler);
  }

  adjustToggleButtonPosition() {
    if (!this.toggleButton) return;

    const rect = this.toggleButton.getBoundingClientRect();
    const buttonWidth = rect.width || this.buttonWidth || 60;
    const buttonHeight = rect.height || this.buttonHeight || 30;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let currentLeft = parseFloat(this.toggleButton.style.left);
    let currentTop = parseFloat(this.toggleButton.style.top);
    let currentRight = parseFloat(this.toggleButton.style.right);
    let currentBottom = parseFloat(this.toggleButton.style.bottom);

    const isUsingLeftTop =
      !isNaN(currentLeft) &&
      this.toggleButton.style.left !== "" &&
      !isNaN(currentTop) &&
      this.toggleButton.style.top !== "";
    const isUsingRightBottom =
      !isNaN(currentRight) &&
      this.toggleButton.style.right !== "auto" &&
      !isNaN(currentBottom) &&
      this.toggleButton.style.bottom !== "auto";

    let actualLeft, actualTop;

    if (isUsingLeftTop) {
      actualLeft = currentLeft;
      actualTop = currentTop;
    } else if (isUsingRightBottom) {
      actualLeft = viewportWidth - currentRight - buttonWidth;
      actualTop = viewportHeight - currentBottom - buttonHeight;
    } else {
      actualLeft = rect.left;
      actualTop = rect.top;
    }

    const maxX = viewportWidth - buttonWidth;
    const maxY = viewportHeight - buttonHeight;

    let newLeft = Math.max(0, Math.min(actualLeft, maxX));
    let newTop = Math.max(0, Math.min(actualTop, maxY));

    const distanceFromLeft = newLeft;
    const distanceFromTop = newTop;
    const distanceFromRight = viewportWidth - newLeft - buttonWidth;
    const distanceFromBottom = viewportHeight - newTop - buttonHeight;

    const useRightBottom =
      distanceFromRight < distanceFromLeft ||
      distanceFromBottom < distanceFromTop;

    if (useRightBottom) {
      const newRight = viewportWidth - newLeft - buttonWidth;
      const newBottom = viewportHeight - newTop - buttonHeight;

      this.toggleButton.style.left = "auto";
      this.toggleButton.style.top = "auto";
      this.toggleButton.style.right = `${newRight}px`;
      this.toggleButton.style.bottom = `${newBottom}px`;

      chrome.storage.local.set({
        toggleButtonPosition: {
          right: newRight,
          bottom: newBottom,
        },
      });
    } else {
      this.toggleButton.style.left = `${newLeft}px`;
      this.toggleButton.style.top = `${newTop}px`;
      this.toggleButton.style.right = "auto";
      this.toggleButton.style.bottom = "auto";

      chrome.storage.local.set({
        toggleButtonPosition: {
          left: newLeft,
          top: newTop,
        },
      });
    }
  }

  updateToggleButtonState(savedPosition) {
    if (!this.toggleButton) return;

    const button = this.toggleButton.querySelector(".toggle-switch");
    button.className = `toggle-switch ${
      this.isEnabled ? "enabled" : "disabled"
    }`;

    const icon = button.querySelector("i");
    icon.className = `fas fa-${this.isEnabled ? "image" : "times"} toggle-icon`;

    if (savedPosition) {
      if (
        savedPosition.right !== undefined &&
        savedPosition.bottom !== undefined
      ) {
        this.toggleButton.style.right = `${savedPosition.right}px`;
        this.toggleButton.style.bottom = `${savedPosition.bottom}px`;
        this.toggleButton.style.left = "auto";
        this.toggleButton.style.top = "auto";
      } else if (
        savedPosition.left !== undefined &&
        savedPosition.top !== undefined
      ) {
        this.toggleButton.style.left = `${savedPosition.left}px`;
        this.toggleButton.style.top = `${savedPosition.top}px`;
        this.toggleButton.style.right = "auto";
        this.toggleButton.style.bottom = "auto";
      }
    }
  }

  setupDragFunctionality() {
    this.toggleButton.addEventListener("mousedown", (e) => {
      if (e.target.closest(".toggle-switch")) {
        return;
      }

      this.isDragging = false;
      this.hasDragged = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;

      const rect = this.toggleButton.getBoundingClientRect();
      this.buttonStartX = rect.left;
      this.buttonStartY = rect.top;

      document.addEventListener("mousemove", this.handleDrag);
      document.addEventListener("mouseup", this.handleDragEnd);
      e.preventDefault();
    });

    const toggleSwitch = this.toggleButton.querySelector(".toggle-switch");
    toggleSwitch.addEventListener("mousedown", (e) => {
      const startX = e.clientX;
      const startY = e.clientY;
      this.hasDragged = false;

      const checkDrag = (moveEvent) => {
        const deltaX = Math.abs(moveEvent.clientX - startX);
        const deltaY = Math.abs(moveEvent.clientY - startY);

        if (deltaX > 5 || deltaY > 5) {
          this.isDragging = true;
          this.hasDragged = true;
          this.dragStartX = moveEvent.clientX;
          this.dragStartY = moveEvent.clientY;

          const rect = this.toggleButton.getBoundingClientRect();
          this.buttonStartX = rect.left;
          this.buttonStartY = rect.top;

          document.addEventListener("mousemove", this.handleDrag);
          document.addEventListener("mouseup", this.handleDragEnd);
          document.removeEventListener("mousemove", checkDrag);
          e.preventDefault();
        }
      };

      document.addEventListener("mousemove", checkDrag);

      const cleanup = () => {
        document.removeEventListener("mousemove", checkDrag);
        document.removeEventListener("mouseup", cleanup);
      };
      document.addEventListener("mouseup", cleanup);
    });
  }

  handleDrag = (e) => {
    if (!this.isDragging) {
      const deltaX = Math.abs(e.clientX - this.dragStartX);
      const deltaY = Math.abs(e.clientY - this.dragStartY);
      if (deltaX > 5 || deltaY > 5) {
        this.isDragging = true;
        this.hasDragged = true;
        if (!this.buttonWidth || !this.buttonHeight) {
          const rect = this.toggleButton.getBoundingClientRect();
          this.buttonWidth = rect.width;
          this.buttonHeight = rect.height;
        }
      } else {
        return;
      }
    }

    const deltaX = e.clientX - this.dragStartX;
    const deltaY = e.clientY - this.dragStartY;

    let newX = this.buttonStartX + deltaX;
    let newY = this.buttonStartY + deltaY;

    newX = Math.max(0, Math.min(newX, window.innerWidth - this.buttonWidth));
    newY = Math.max(0, Math.min(newY, window.innerHeight - this.buttonHeight));

    this.toggleButton.style.left = `${newX}px`;
    this.toggleButton.style.top = `${newY}px`;
    this.toggleButton.style.right = "auto";
    this.toggleButton.style.bottom = "auto";
  };

  handleDragEnd = (e) => {
    if (this.isDragging) {
      const rect = this.toggleButton.getBoundingClientRect();
      const buttonWidth = this.buttonWidth || rect.width;
      const buttonHeight = this.buttonHeight || rect.height;
      const threshold = 50;

      const maxX = window.innerWidth - buttonWidth;
      const maxY = window.innerHeight - buttonHeight;

      if (rect.left > maxX - threshold || rect.top > maxY - threshold) {
        const right = window.innerWidth - rect.left - buttonWidth;
        const bottom = window.innerHeight - rect.top - buttonHeight;

        this.toggleButton.style.left = "auto";
        this.toggleButton.style.top = "auto";
        this.toggleButton.style.right = `${right}px`;
        this.toggleButton.style.bottom = `${bottom}px`;

        chrome.storage.local.set({
          toggleButtonPosition: {
            right: right,
            bottom: bottom,
          },
        });
      } else {
        chrome.storage.local.set({
        toggleButtonPosition: {
          left: rect.left,
          top: rect.top,
        },
      });
      }

      this.buttonWidth = 0;
      this.buttonHeight = 0;
    }

    this.isDragging = false;
    document.removeEventListener("mousemove", this.handleDrag);
    document.removeEventListener("mouseup", this.handleDragEnd);

    setTimeout(() => {
      this.hasDragged = false;
    }, 100);
  };

  setupCardDragFunctionality() {
    if (!this.currentPopup) return;

    const cardHeader = this.currentPopup.querySelector(".fidp-card-header");
    const cardContent = this.currentPopup.querySelector(".fidp-card-content");
    const cardFooter = this.currentPopup.querySelector(".fidp-card-footer");

    if (cardHeader) {
      cardHeader.style.cursor = "move";
      cardHeader.style.userSelect = "none";
    }

    const handleDragStart = (e) => {
      if (
        e.target.tagName === "BUTTON" ||
        e.target.closest("button") ||
        e.target.tagName === "A" ||
        e.target.closest("a") ||
        e.target.closest(".fidp-copy-btn") ||
        e.target.closest(".fidp-footer-badge")
      ) {
        return;
      }

      this.isCardDragging = false;
      this.cardDragStartX = e.clientX;
      this.cardDragStartY = e.clientY;

      const rect = this.currentPopup.getBoundingClientRect();
      this.cardStartX = rect.left + window.scrollX;
      this.cardStartY = rect.top + window.scrollY;
      this.cardWidth = rect.width;
      this.cardHeight = rect.height;

      document.addEventListener("mousemove", this.handleCardDrag);
      document.addEventListener("mouseup", this.handleCardDragEnd);

      e.preventDefault();
      e.stopPropagation();
    };

    if (cardHeader) {
      cardHeader.addEventListener("mousedown", handleDragStart);
    }

    if (cardContent) {
      cardContent.style.cursor = "move";
      cardContent.style.userSelect = "none";
      cardContent.addEventListener("mousedown", handleDragStart);
    }

    if (cardFooter) {
      cardFooter.style.cursor = "move";
      cardFooter.style.userSelect = "none";
      cardFooter.addEventListener("mousedown", (e) => {
        if (!e.target.closest(".fidp-footer-badge")) {
          handleDragStart(e);
        }
      });
    }
  }

  handleCardDrag = (e) => {
    if (!this.isCardDragging) {
      const deltaX = Math.abs(e.clientX - this.cardDragStartX);
      const deltaY = Math.abs(e.clientY - this.cardDragStartY);
      if (deltaX > 5 || deltaY > 5) {
        this.isCardDragging = true;
      } else {
        return;
      }
    }

    if (!this.isCardDragging || !this.currentPopup) return;

    const deltaX = e.clientX - this.cardDragStartX;
    const deltaY = e.clientY - this.cardDragStartY;

    let newX = this.cardStartX + deltaX;
    let newY = this.cardStartY + deltaY;

    const minX = window.scrollX;
    const minY = window.scrollY;
    const maxX = window.scrollX + window.innerWidth - this.cardWidth;
    const maxY = window.scrollY + window.innerHeight - this.cardHeight;

    newX = Math.max(minX, Math.min(newX, maxX));
    newY = Math.max(minY, Math.min(newY, maxY));

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
    }

    this.rafId = requestAnimationFrame(() => {
      if (this.currentPopup) {
    this.currentPopup.style.left = `${newX}px`;
    this.currentPopup.style.top = `${newY}px`;
      }
      this.rafId = null;
    });
  };

  handleCardDragEnd = (e) => {
    this.isCardDragging = false;
    this.cardWidth = 0;
    this.cardHeight = 0;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    document.removeEventListener("mousemove", this.handleCardDrag);
    document.removeEventListener("mouseup", this.handleCardDragEnd);
  };

  toggleExtension() {
    this.isEnabled = !this.isEnabled;
    chrome.storage.local.set({ imageDataEnabled: this.isEnabled });

    const button = this.toggleButton.querySelector(".toggle-switch");
    if (button) {
    button.className = `toggle-switch ${
      this.isEnabled ? "enabled" : "disabled"
    }`;

    const icon = button.querySelector("i");
      if (icon) {
        icon.className = `fas fa-${
          this.isEnabled ? "image" : "times"
        } toggle-icon`;
      }
    }

    if (this.currentPopup) {
      this.currentPopup.remove();
      this.currentPopup = null;
    }

    // Restore title attribute if extension is being disabled
    if (!this.isEnabled && this.currentImage && this.originalTitle !== null) {
      if (this.originalTitle === "") {
        this.currentImage.removeAttribute("title");
      } else {
        this.currentImage.title = this.originalTitle;
      }
      this.originalTitle = null;
      this.currentImage = null;
    }
  }

  attachImageListeners() {
    if (this.boundHandleMouseOver) {
      document.removeEventListener("mouseover", this.boundHandleMouseOver);
    }
    if (this.boundHandleMouseOut) {
      document.removeEventListener("mouseout", this.boundHandleMouseOut);
    }

    this.boundHandleMouseOver = this.handleMouseOver.bind(this);
    this.boundHandleMouseOut = this.handleMouseOut.bind(this);

    document.addEventListener("mouseover", this.boundHandleMouseOver, {
      passive: true,
    });
    document.addEventListener("mouseout", this.boundHandleMouseOut, {
      passive: true,
    });
  }

  handleMouseOver(event) {
    if (!this.isEnabled) return;

    const img = event.target.closest("img");
    if (!img) return;

    if (this.currentImage === img) return;

    // Restore title for previous image if switching to a new image
    if (this.currentImage && this.originalTitle !== null) {
      if (this.originalTitle === "") {
        this.currentImage.removeAttribute("title");
      } else {
        this.currentImage.title = this.originalTitle;
      }
      this.originalTitle = null;
    }

    if (this.hoverTimeout) {
      clearTimeout(this.hoverTimeout);
      this.hoverTimeout = null;
    }
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }

    if (this.currentPopup && this.currentImage !== img) {
      this.currentPopup.remove();
      this.currentPopup = null;
    }

    this.currentImage = img;

    // Store and remove title attribute to prevent native tooltip
    if (img.hasAttribute("title")) {
      this.originalTitle = img.title || "";
      img.removeAttribute("title");
    } else {
      this.originalTitle = null;
    }

    this.hoverTimeout = setTimeout(() => {
      if (this.currentImage === img) {
        this.showImageData(img, event);
      }
    }, 50);
  }

  handleMouseOut(event) {
    if (!this.isEnabled) return;

    const img = event.target.closest("img");
    if (!img) return;

    if (this.currentImage !== img) return;

    if (this.hoverTimeout) {
      clearTimeout(this.hoverTimeout);
      this.hoverTimeout = null;
    }

    const relatedTarget = event.relatedTarget;
    
    // If mouse is moving to the popup, don't hide
    if (
      relatedTarget &&
      this.currentPopup &&
      this.currentPopup.contains(relatedTarget)
    ) {
      return;
    }

    // If mouse is moving to another image, don't hide (will be handled by handleMouseOver)
    if (relatedTarget && relatedTarget.closest("img")) {
      return;
    }

    // Mouse has left the image and not going to popup or another image - hide immediately
    this.hideTimeout = setTimeout(() => {
      this.hideImageData();
    }, 50);
  }

  showImageData(img, event) {
    if (this.currentImage !== img) return;

    if (this.currentPopup) {
      this.currentPopup.remove();
      this.currentPopup = null;
    }

    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }

    const imageData = this.getBasicImageData(img);

    this.currentPopup = document.createElement("div");
    this.currentPopup.id = "fetch-image-data-popup";
    this.currentPopup.innerHTML = this.createPopupHTML(imageData, img);

    // Append to DOM first (off-screen) to measure actual dimensions
    this.currentPopup.style.cssText = `
      position: absolute;
      left: -9999px;
      top: -9999px;
      visibility: hidden;
      z-index: 2147483647;
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    `;
    document.body.appendChild(this.currentPopup);

    // Measure actual popup dimensions
    const popupRect = this.currentPopup.getBoundingClientRect();
    const popupWidth = popupRect.width;
    const popupHeight = popupRect.height;

    const rect = img.getBoundingClientRect();
    const spacing = 10;

    const viewportRight = window.scrollX + window.innerWidth;
    const viewportBottom = window.scrollY + window.innerHeight;
    const viewportTop = window.scrollY;
    const viewportLeft = window.scrollX;

    const imageRight = rect.right + window.scrollX;
    const imageLeft = rect.left + window.scrollX;
    const imageTop = rect.top + window.scrollY;
    const imageBottom = rect.bottom + window.scrollY;

    let left, top;
    let positionPreference = [];

    const spaceRight = viewportRight - imageRight;
    const spaceLeft = imageLeft - viewportLeft;
    const spaceBottom = viewportBottom - imageBottom;
    const spaceTop = imageTop - viewportTop;

    if (spaceRight >= popupWidth + spacing) {
      positionPreference.push({ side: "right", space: spaceRight });
    }
    if (spaceLeft >= popupWidth + spacing) {
      positionPreference.push({ side: "left", space: spaceLeft });
      }
    if (spaceBottom >= popupHeight + spacing) {
      positionPreference.push({ side: "bottom", space: spaceBottom });
    }
    if (spaceTop >= popupHeight + spacing) {
      positionPreference.push({ side: "top", space: spaceTop });
    }

    positionPreference.sort((a, b) => b.space - a.space);

    if (positionPreference.length > 0) {
      const preferred = positionPreference[0].side;

      if (preferred === "right") {
        left = imageRight + spacing;
        top = imageTop;
      } else if (preferred === "left") {
        left = imageLeft - popupWidth - spacing;
        top = imageTop;
      } else if (preferred === "bottom") {
        left = imageLeft;
        top = imageBottom + spacing;
      } else {
        left = imageLeft;
        top = imageTop - popupHeight - spacing;
      }
    } else {
      // Fallback: position at bottom-right of image, clamped to viewport
      left = imageRight + spacing;
      top = imageBottom + spacing;
    }

    // Ensure the popup stays within viewport bounds
    // Clamp left position
    left = Math.max(viewportLeft + spacing, Math.min(left, viewportRight - popupWidth - spacing));
    // Clamp top position - ensure footer doesn't overflow
    top = Math.max(viewportTop + spacing, Math.min(top, viewportBottom - popupHeight - spacing));

    // Update popup position and make it visible
    this.currentPopup.style.cssText = `
      position: absolute;
      left: ${left}px;
      top: ${top}px;
      z-index: 2147483647;
      margin: 0;
      padding: 0;
      box-sizing: border-box;
      visibility: visible;
    `;
    this.setupCardDragFunctionality();

    this.currentPopup.addEventListener("mouseenter", (e) => {
      if (this.hideTimeout) {
        clearTimeout(this.hideTimeout);
        this.hideTimeout = null;
      }
    });

    this.currentPopup.addEventListener("mouseleave", (e) => {
      if (this.isCardDragging) return;
      
      // Check if mouse is moving to the image
      const relatedTarget = e.relatedTarget;
      if (relatedTarget && this.currentImage && this.currentImage.contains(relatedTarget)) {
        return;
      }
      
      // Mouse left popup and not going to image - hide immediately
      this.hideImageData();
    });

    this.attachCopyListeners();

    this.loadAsyncImageData(img, imageData);
  }

  getBasicImageData(img) {
    const imgSrc = img.src || img.getAttribute("src") || "N/A";
    const title = this.originalTitle !== null ? this.originalTitle : (img.title || "N/A");

      return {
      src: imgSrc,
      name: this.getImageName(img),
      alt: img.alt || "N/A",
      title: title,
      renderedWidth: img.width || 0,
      renderedHeight: img.height || 0,
      renderedSize: `${img.width || 0} × ${img.height || 0}`,
      renderedAspectRatio: this.calculateAspectRatio(img.width, img.height),
      intrinsicWidth: img.naturalWidth || 0,
      intrinsicHeight: img.naturalHeight || 0,
      intrinsicSize: `${img.naturalWidth || 0} × ${img.naturalHeight || 0}`,
      intrinsicAspectRatio: this.calculateAspectRatio(
        img.naturalWidth,
        img.naturalHeight
      ),
      size: "Loading...",
      loadTime: "Measuring...",
    };
  }

  async loadAsyncImageData(img, basicData) {
    if (this.currentImage !== img) return;

    const imgSrc = img.src || img.getAttribute("src") || "N/A";

    if (this.imageCache.has(imgSrc)) {
      const cached = this.imageCache.get(imgSrc);
      this.updatePopupData(cached.size, cached.loadTime);
      return;
    }

    try {
      const startTime = performance.now();
      let response;

      try {
        response = await fetch(imgSrc, {
          method: "HEAD",
          cache: "force-cache",
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (e) {
        try {
        response = await fetch(imgSrc, { cache: "force-cache" });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
        } catch (fetchError) {
          throw fetchError;
        }
      }

      const endTime = performance.now();
      const contentLength = response.headers.get("content-length");

      let size;
      if (contentLength) {
        const parsedSize = parseInt(contentLength, 10);
        if (!isNaN(parsedSize)) {
          size = this.formatFileSize(parsedSize);
      } else {
        const blob = await response.blob();
          size = this.formatFileSize(blob.size);
      }
      } else {
        const blob = await response.blob();
        size = this.formatFileSize(blob.size);
      }

      const loadTime = this.formatLoadTime(endTime - startTime);

      if (this.imageCache.size > 100) {
        const firstKey = this.imageCache.keys().next().value;
        this.imageCache.delete(firstKey);
      }

      this.imageCache.set(imgSrc, {
        src: basicData.src,
        name: basicData.name,
        alt: basicData.alt,
        title: basicData.title,
        size: size,
        loadTime: loadTime,
      });

      if (this.currentImage === img && this.currentPopup) {
        this.updatePopupData(size, loadTime);
      }
    } catch (error) {
      if (this.currentImage === img && this.currentPopup) {
        this.updatePopupData("Unknown", "Unknown");
      }
    }
  }

  updatePopupData(size, loadTime) {
    if (!this.currentPopup) return;

    const sizeBadge = this.currentPopup.querySelector(
      ".fidp-size-badge .fidp-badge-value"
    );
    const loadTimeBadge = this.currentPopup.querySelector(
      ".fidp-intrinsic-badge .fidp-badge-value"
    );

    if (sizeBadge) {
      sizeBadge.textContent = size;
    }
    if (loadTimeBadge) {
      loadTimeBadge.textContent = loadTime;
    }
  }

  hideImageData() {
    if (this.currentPopup) {
      this.currentPopup.remove();
      this.currentPopup = null;
    }
    
    // Restore title attribute if it was removed
    if (this.currentImage && this.originalTitle !== null) {
      if (this.originalTitle === "") {
        this.currentImage.removeAttribute("title");
      } else {
        this.currentImage.title = this.originalTitle;
      }
      this.originalTitle = null;
    }
    
    this.currentImage = null;
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }
  }

  getImageName(img) {
    const src = img.src || img.getAttribute("src") || "";
    const name = src.split("/").pop();
    return name || "N/A";
  }

  calculateAspectRatio(width, height) {
    if (!width || !height) return "N/A";
    const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
    const divisor = gcd(width, height);
    const ratioW = width / divisor;
    const ratioH = height / divisor;
    return `${ratioW}:${ratioH}`;
  }

  generateImageTag(data, imgElement) {
    let tag = `<img`;

    const attributes = imgElement.attributes;
    let hasTitleAttribute = false;
    
    for (let i = 0; i < attributes.length; i++) {
      const attr = attributes[i];
      if (attr.name === "title") {
        hasTitleAttribute = true;
      }
      const escapedValue = attr.value.replace(/"/g, "&quot;");
      tag += ` ${attr.name}="${escapedValue}"`;
    }

    // If title was removed but we have the original, add it back
    if (!hasTitleAttribute && this.originalTitle !== null && this.originalTitle !== "") {
      const escapedTitle = this.originalTitle.replace(/"/g, "&quot;");
      tag += ` title="${escapedTitle}"`;
    }

    tag += ` />`;
    return tag;
  }

  formatFileSize(bytes) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  formatLoadTime(ms) {
    if (ms < 1) return "< 1ms";
    if (ms < 1000) return `${Math.round(ms)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  }

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  createPopupHTML(data, imgElement) {
    const escapedSrc = this.escapeHtml(data.src);
    const escapedName = this.escapeHtml(data.name);
    const escapedAlt = this.escapeHtml(data.alt);
    const escapedTitle = this.escapeHtml(data.title);

    return `
      <div class="fidp-image-data-card">
      <div class="fidp-card-header">
        <h3>
          <i class="fas fa-image"></i>
          Image Inspector
        </h3>
      </div>
      <div class="fidp-card-content">
        <div class="fidp-data-row">
          <label style="color: #007bff">
            <i class="fas fa-link" style="color: #007bff"></i>
            Path:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedSrc}</span>
            <button class="fidp-copy-btn" data-copy="${escapedSrc}">
              <i class="fas fa-copy"></i>
            </button>
          </div>
        </div>

        <div class="fidp-data-row">
          <label style="color: #7c3aed">
            <i class="fas fa-file" style="color: #7c3aed"></i>
            Name:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedName}</span>
            <button class="fidp-copy-btn" data-copy="${escapedName}">
              <i class="fas fa-copy"></i>
            </button>
          </div>
        </div>

        <div class="fidp-data-row">
          <label style="color: #208142">
            <i class="fas fa-tag" style="color: #208142"></i>
            Alt:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedAlt}</span>
            <button class="fidp-copy-btn" data-copy="${escapedAlt}">
              <i class="fas fa-copy"></i>
            </button>
          </div>
        </div>

        <div class="fidp-data-row">
          <label style="color: #a83a3a">
            <i class="fas fa-heading" style="color: #a83a3a"></i>
            Title:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedTitle}</span>
            <button class="fidp-copy-btn" data-copy="${escapedTitle}">
              <i class="fas fa-copy"></i>
            </button>
          </div>
        </div>
      </div>

      <div class="fidp-card-footer">
        <div class="fidp-footer-row">
          <div class="fidp-footer-badge fidp-rendered-badge">
            <i class="fas fa-expand-arrows-alt"></i>
            <span class="fidp-badge-label">Rendered</span>
            <span class="fidp-badge-value"
              >${data.renderedSize} (${data.renderedAspectRatio})</span
            >
          </div>
          <div class="fidp-footer-badge fidp-intrinsic-ratio">
            <i class="fas fa-expand"></i>
            <span class="fidp-badge-label">Intrinsic</span>
            <span class="fidp-badge-value"
              >${data.intrinsicSize} (${data.intrinsicAspectRatio})</span
            >
          </div>
          <div class="fidp-footer-badge fidp-copy-tag-badge fidp-rendered-ratio" data-tag="${this.generateImageTag(
            data,
            imgElement
          ).replace(/"/g, "&quot;")}">
            <i class="fas fa-code"></i>
            <span class="fidp-badge-label">Copy Tag</span>
            <span class="fidp-badge-value">HTML</span>
          </div>
        </div>

        <div class="fidp-footer-row">
          <div class="fidp-footer-badge fidp-size-badge">
            <i class="fas fa-weight"></i>
            <span class="fidp-badge-label">File Size</span>
            <span class="fidp-badge-value">${data.size}</span>
          </div>
          <div class="fidp-footer-badge fidp-intrinsic-badge">
            <i class="fas fa-clock"></i>
            <span class="fidp-badge-label">Load Time</span>
            <span class="fidp-badge-value">${data.loadTime}</span>
          </div>
          <div class="fidp-footer-badge fidp-download-badge" data-src="${escapedSrc}">
            <i class="fas fa-download"></i>
            <span class="fidp-badge-label">Download</span>
            <span class="fidp-badge-value">Image</span>
          </div>
        </div>
      </div>
    </div>
    `;
  }

  attachCopyListeners() {
    const copyButtons = this.currentPopup.querySelectorAll(".fidp-copy-btn");
    copyButtons.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.stopPropagation();
        const textToCopy = button.getAttribute("data-copy");
        this.copyToClipboard(textToCopy);
        this.showCopyFeedback(button);
      });
    });

    // Add copy tag functionality
    const copyTagButton = this.currentPopup.querySelector(
      ".fidp-copy-tag-badge"
    );
    if (copyTagButton) {
      copyTagButton.addEventListener("click", (e) => {
        e.stopPropagation();
        const imageTag = copyTagButton.getAttribute("data-tag");
        this.copyToClipboard(imageTag);
        this.showCopyTagFeedback(copyTagButton);
      });
    }

    // Add download functionality
    const downloadButton = this.currentPopup.querySelector(
      ".fidp-download-badge"
    );
    if (downloadButton) {
      downloadButton.addEventListener("click", (e) => {
        e.stopPropagation();
        const imageSrc = downloadButton.getAttribute("data-src");
        this.downloadImage(imageSrc);
        this.showDownloadFeedback(downloadButton);
      });
    }
  }

  async copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
    }
  }

  showCopyFeedback(button) {
    const originalHTML = button.innerHTML;
    button.innerHTML = `<i class="fas fa-check"></i>`;
    button.style.background = "#d1fae5";
    button.style.borderColor = "#10b981";
    button.style.color = "#10b981";

    setTimeout(() => {
      button.innerHTML = originalHTML;
      button.style.background = "";
      button.style.borderColor = "";
      button.style.color = "";
    }, 1000);
  }

  async downloadImage(imageSrc) {
    try {
      const response = await fetch(imageSrc);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = this.getImageName({ src: imageSrc });
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      window.URL.revokeObjectURL(url);
    } catch (error) {
      this.showDownloadError();
    }
  }

  showDownloadError() {
    const downloadButton = this.currentPopup?.querySelector(
      ".fidp-download-badge"
    );
    if (!downloadButton) return;

    const originalHTML = downloadButton.innerHTML;
    downloadButton.innerHTML = `
      <i class="fas fa-exclamation-triangle"></i>
      <span class="fidp-badge-label">Error</span>
      <span class="fidp-badge-value">Failed</span>
    `;
    downloadButton.style.background = "#fee2e2";
    downloadButton.style.color = "#dc2626";

    setTimeout(() => {
      downloadButton.innerHTML = originalHTML;
      downloadButton.style.background = "";
      downloadButton.style.color = "";
    }, 2000);
  }

  showCopyTagFeedback(button) {
    const originalHTML = button.innerHTML;
    button.innerHTML = `
      <i class="fas fa-check"></i>
      <span class="fidp-badge-label">Copied</span>
      <span class="fidp-badge-value">HTML</span>
    `;
    button.style.background = "#d1fae5";
    button.style.color = "#10b981";

    setTimeout(() => {
      button.innerHTML = originalHTML;
      button.style.background = "";
      button.style.color = "";
    }, 1500);
  }

  showDownloadFeedback(button) {
    const originalHTML = button.innerHTML;
    button.innerHTML = `
      <i class="fas fa-check"></i>
      <span class="fidp-badge-label">Downloaded</span>
      <span class="fidp-badge-value">Success</span>
    `;
    button.style.background = "#d1fae5";
    button.style.color = "#10b981";

    setTimeout(() => {
      button.innerHTML = originalHTML;
      button.style.background = "";
      button.style.color = "";
    }, 2000);
  }
}

const imageInspector = new ImageInspector();
