class ImageInspector {
  constructor() {
    this.isEnabled = false;
    this.currentPopup = null;
    this.toggleButton = null;
    this.hoverTimeout = null;
    this.hideTimeout = null;
    this.currentImage = null;
    this.imageCache = new Map();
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
    this.originalTitle = null;
    this.isButtonDragging = false;
    this.buttonDragStartX = 0;
    this.buttonDragStartY = 0;
    this.buttonInitialX = 0;
    this.buttonInitialY = 0;
    this.hasDragged = false;
    this.justFinishedDragging = false;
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
      // Only adjust position if no saved position exists, or after a delay to ensure it's within bounds
      setTimeout(() => {
        if (!result.toggleButtonPosition) {
          this.adjustToggleButtonPosition();
        } else {
          // Just ensure it's within bounds without changing the saved position
          this.ensureButtonInViewport();
        }
      }, 100);
    }

    // Listen for storage changes to sync toggle state across all tabs
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes.imageDataEnabled) {
        const newValue = changes.imageDataEnabled.newValue;
        // Only update if the value actually changed (to avoid unnecessary updates)
        if (this.isEnabled !== newValue) {
          this.isEnabled = newValue;
          this.updateToggleButtonVisualState();

          // If disabling, close any open popup and restore title
          if (!this.isEnabled && this.currentPopup) {
            this.currentPopup.remove();
            this.currentPopup = null;
          }

          // Restore title attribute if extension is being disabled
          if (
            !this.isEnabled &&
            this.currentImage &&
            this.originalTitle !== null
          ) {
            if (this.originalTitle === "") {
              this.currentImage.removeAttribute("title");
            } else {
              this.currentImage.title = this.originalTitle;
            }
            this.originalTitle = null;
            this.currentImage = null;
          }
        }
      }
    });
  }

  injectStyles() {
    if (document.getElementById("fetch-image-data-styles")) return;

    // No longer loading Font Awesome - using inline SVG icons instead
    // This prevents conflicts with site's Font Awesome library
  }

  async createToggleButton(savedPosition) {
    if (!document.body) return;

    const existingButton = document.getElementById("fetch-image-data-toggle");
    if (existingButton) {
      existingButton.remove();
    }

    this.toggleButton = document.createElement("div");
    this.toggleButton.id = "fetch-image-data-toggle";
    // Use inline SVG icons to avoid Font Awesome conflicts
    const imageIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" fill="currentColor"/></svg>`;
    const timesIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor"/></svg>`;
    const gripIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="9" cy="5" r="1.5" fill="currentColor"/><circle cx="9" cy="12" r="1.5" fill="currentColor"/><circle cx="9" cy="19" r="1.5" fill="currentColor"/><circle cx="15" cy="5" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="15" cy="19" r="1.5" fill="currentColor"/></svg>`;

    this.toggleButton.innerHTML = `
      <div class="toggle-drag-handle">
        ${gripIcon}
      </div>
      <div class="toggle-switch ${this.isEnabled ? "enabled" : "disabled"}">
        <div class="toggle-slider">
          ${this.isEnabled ? imageIcon : timesIcon}
        </div>
      </div>
    `;

    if (savedPosition) {
      if (
        savedPosition.right !== undefined &&
        savedPosition.bottom !== undefined
      ) {
        this.toggleButton.style.setProperty(
          "right",
          `${savedPosition.right}px`,
          "important"
        );
        this.toggleButton.style.setProperty(
          "bottom",
          `${savedPosition.bottom}px`,
          "important"
        );
        this.toggleButton.style.setProperty("left", "auto", "important");
        this.toggleButton.style.setProperty("top", "auto", "important");
      } else if (
        savedPosition.left !== undefined &&
        savedPosition.top !== undefined
      ) {
        this.toggleButton.style.setProperty(
          "left",
          `${savedPosition.left}px`,
          "important"
        );
        this.toggleButton.style.setProperty(
          "top",
          `${savedPosition.top}px`,
          "important"
        );
        this.toggleButton.style.setProperty("right", "auto", "important");
        this.toggleButton.style.setProperty("bottom", "auto", "important");
      }
    }

    document.body.appendChild(this.toggleButton);
    this.setupDragFunctionality();
    this.setupResizeHandler();

    const toggleSwitch = this.toggleButton.querySelector(".toggle-switch");
    if (toggleSwitch) {
      toggleSwitch.addEventListener("click", (e) => {
        if (this.hasDragged) {
          e.preventDefault();
          e.stopPropagation();
          this.hasDragged = false;
          return;
        }
        this.toggleExtension();
      });
    }
  }

  setupResizeHandler() {
    if (this.resizeHandler) {
      window.removeEventListener("resize", this.resizeHandler);
    }

    let resizeTimeout;
    this.resizeHandler = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        if (!this.isButtonDragging && !this.justFinishedDragging) {
          this.ensureButtonInViewport();
        }
      }, 100);
    };

    window.addEventListener("resize", this.resizeHandler);
  }

  setupDragFunctionality() {
    if (!this.toggleButton) return;

    // Make the entire button draggable, but exclude the toggle switch itself
    const toggleSwitch = this.toggleButton.querySelector(".toggle-switch");
    const dragHandle = this.toggleButton.querySelector(".toggle-drag-handle");

    const handleDragStart = (e) => {
      // Don't start drag if clicking directly on the toggle switch
      if (e.target.closest(".toggle-switch")) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      // Get current button position from getBoundingClientRect (always viewport-relative)
      const rect = this.toggleButton.getBoundingClientRect();
      const buttonWidth = rect.width;
      const buttonHeight = rect.height;

      // Calculate offset from mouse to button's top-left corner
      const offsetX = e.clientX - rect.left;
      const offsetY = e.clientY - rect.top;

      this.isButtonDragging = false;
      this.hasDragged = false;
      this.buttonDragStartX = e.clientX;
      this.buttonDragStartY = e.clientY;

      const handleMouseMove = (moveEvent) => {
        const deltaX = moveEvent.clientX - this.buttonDragStartX;
        const deltaY = moveEvent.clientY - this.buttonDragStartY;

        // Check if user has moved enough to consider it a drag
        if (!this.isButtonDragging) {
          const moveDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
          if (moveDistance > 5) {
            this.isButtonDragging = true;
            this.hasDragged = true;
          } else {
            return;
          }
        }

        // Calculate new position: mouse position minus the offset
        let newX = moveEvent.clientX - offsetX;
        let newY = moveEvent.clientY - offsetY;

        // Constrain to viewport bounds (account for drag handle on left, 18px)
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const dragHandleWidth = 18;
        const totalWidth = buttonWidth + dragHandleWidth;
        const maxX = viewportWidth - totalWidth;
        const maxY = viewportHeight - buttonHeight;

        newX = Math.max(dragHandleWidth, Math.min(newX, maxX));
        newY = Math.max(0, Math.min(newY, maxY));

        // Update button position immediately using left/top with !important to override CSS
        this.toggleButton.style.setProperty("left", `${newX}px`, "important");
        this.toggleButton.style.setProperty("top", `${newY}px`, "important");
        this.toggleButton.style.setProperty("right", "auto", "important");
        this.toggleButton.style.setProperty("bottom", "auto", "important");
      };

      const handleMouseUp = (upEvent) => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);

        if (this.isButtonDragging) {
          // Get final position from the button's current style (not getBoundingClientRect)
          const currentLeft = parseFloat(this.toggleButton.style.left);
          const currentTop = parseFloat(this.toggleButton.style.top);

          // If we have valid left/top values, save them as-is
          // Don't automatically switch positioning systems - respect user's exact placement
          if (
            !isNaN(currentLeft) &&
            !isNaN(currentTop) &&
            this.toggleButton.style.left !== "" &&
            this.toggleButton.style.top !== ""
          ) {
            // Always save as left/top to preserve exact user placement
            chrome.storage.local.set({
              toggleButtonPosition: {
                left: currentLeft,
                top: currentTop,
              },
            });
          }

          // Set flag to prevent adjustToggleButtonPosition from interfering
          this.justFinishedDragging = true;

          // Reset drag state after a short delay to allow click event to process
          setTimeout(() => {
            this.hasDragged = false;
            this.justFinishedDragging = false;
          }, 200);
        }

        this.isButtonDragging = false;
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    };

    // Attach drag to both the button container and drag handle
    this.toggleButton.addEventListener("mousedown", handleDragStart);
    if (dragHandle) {
      dragHandle.addEventListener("mousedown", handleDragStart);
    }
  }

  ensureButtonInViewport() {
    if (
      !this.toggleButton ||
      this.isButtonDragging ||
      this.justFinishedDragging
    )
      return;

    const rect = this.toggleButton.getBoundingClientRect();
    const buttonWidth = rect.width;
    const buttonHeight = rect.height;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Account for drag handle width (18px) when checking bounds
    // Drag handle is positioned at left: -18px, so it extends to the left of the button
    const dragHandleWidth = 18;

    // Check if button (including drag handle on the left) is out of bounds
    const isOutOfBounds =
      rect.left - dragHandleWidth < 0 ||
      rect.top < 0 ||
      rect.right > viewportWidth ||
      rect.bottom > viewportHeight;

    if (isOutOfBounds) {
      // Only adjust if out of bounds
      this.adjustToggleButtonPosition();
    }
  }

  adjustToggleButtonPosition() {
    if (
      !this.toggleButton ||
      this.isButtonDragging ||
      this.justFinishedDragging
    )
      return;

    const rect = this.toggleButton.getBoundingClientRect();
    const buttonWidth = rect.width || this.buttonWidth || 60;
    const buttonHeight = rect.height || this.buttonHeight || 30;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Account for drag handle width (18px on the left side now)
    const dragHandleWidth = 18;
    const totalWidth = buttonWidth + dragHandleWidth;

    let currentLeft = parseFloat(this.toggleButton.style.left);
    let currentTop = parseFloat(this.toggleButton.style.top);
    let currentRight = parseFloat(this.toggleButton.style.right);
    let currentBottom = parseFloat(this.toggleButton.style.bottom);

    const isUsingLeftTop =
      !isNaN(currentLeft) &&
      this.toggleButton.style.left !== "" &&
      this.toggleButton.style.left !== "auto" &&
      !isNaN(currentTop) &&
      this.toggleButton.style.top !== "" &&
      this.toggleButton.style.top !== "auto";
    const isUsingRightBottom =
      !isNaN(currentRight) &&
      this.toggleButton.style.right !== "auto" &&
      this.toggleButton.style.right !== "" &&
      !isNaN(currentBottom) &&
      this.toggleButton.style.bottom !== "auto" &&
      this.toggleButton.style.bottom !== "";

    let actualLeft, actualTop;

    if (isUsingLeftTop) {
      actualLeft = currentLeft;
      actualTop = currentTop;
    } else if (isUsingRightBottom) {
      actualLeft = viewportWidth - currentRight - buttonWidth;
      actualTop = viewportHeight - currentBottom - buttonHeight;
    } else {
      // Fallback to getBoundingClientRect if no style is set
      actualLeft = rect.left;
      actualTop = rect.top;
    }

    // Ensure button (including drag handle) stays within viewport
    const maxX = viewportWidth - totalWidth;
    const maxY = viewportHeight - buttonHeight;

    // Account for drag handle on the left - ensure we have space for it
    let newLeft = Math.max(dragHandleWidth, Math.min(actualLeft, maxX));
    let newTop = Math.max(0, Math.min(actualTop, maxY));

    const distanceFromLeft = newLeft;
    const distanceFromTop = newTop;
    const distanceFromRight = viewportWidth - newLeft - totalWidth;
    const distanceFromBottom = viewportHeight - newTop - buttonHeight;

    // Only switch positioning system if button is actually very close to the opposite edge
    // This prevents unnecessary repositioning when button is in the middle of the viewport
    const edgeThreshold = 150; // Only switch if within 150px of the edge

    // Preserve current positioning system unless button is near the opposite edge
    let useRightBottom;
    if (isUsingRightBottom) {
      // Currently using right/bottom - keep it unless very close to left/top edge
      useRightBottom = !(
        distanceFromLeft < edgeThreshold || distanceFromTop < edgeThreshold
      );
    } else if (isUsingLeftTop) {
      // Currently using left/top - only switch if very close to right/bottom edge
      useRightBottom =
        distanceFromRight < edgeThreshold || distanceFromBottom < edgeThreshold;
    } else {
      // No positioning system set - default to left/top (don't auto-switch to right/bottom)
      useRightBottom = false;
    }

    if (useRightBottom) {
      // When using right/bottom, account for drag handle on left
      const newRight = viewportWidth - newLeft - totalWidth;
      const newBottom = viewportHeight - newTop - buttonHeight;

      this.toggleButton.style.setProperty("left", "auto", "important");
      this.toggleButton.style.setProperty("top", "auto", "important");
      this.toggleButton.style.setProperty(
        "right",
        `${newRight}px`,
        "important"
      );
      this.toggleButton.style.setProperty(
        "bottom",
        `${newBottom}px`,
        "important"
      );

      chrome.storage.local.set({
        toggleButtonPosition: {
          right: newRight,
          bottom: newBottom,
        },
      });
    } else {
      this.toggleButton.style.setProperty("left", `${newLeft}px`, "important");
      this.toggleButton.style.setProperty("top", `${newTop}px`, "important");
      this.toggleButton.style.setProperty("right", "auto", "important");
      this.toggleButton.style.setProperty("bottom", "auto", "important");

      chrome.storage.local.set({
        toggleButtonPosition: {
          left: newLeft,
          top: newTop,
        },
      });
    }
  }

  updateToggleButtonVisualState() {
    if (!this.toggleButton) return;

    const button = this.toggleButton.querySelector(".toggle-switch");
    if (!button) return;

    button.className = `toggle-switch ${
      this.isEnabled ? "enabled" : "disabled"
    }`;

    // Update SVG icon
    const imageIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" fill="currentColor"/></svg>`;
    const timesIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor"/></svg>`;
    const slider = button.querySelector(".toggle-slider");
    if (slider) {
      slider.innerHTML = this.isEnabled ? imageIcon : timesIcon;
    }
  }

  updateToggleButtonState(savedPosition) {
    if (!this.toggleButton) return;

    const button = this.toggleButton.querySelector(".toggle-switch");
    button.className = `toggle-switch ${
      this.isEnabled ? "enabled" : "disabled"
    }`;

    // Update SVG icon
    const imageIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" fill="currentColor"/></svg>`;
    const timesIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor"/></svg>`;
    const slider = button.querySelector(".toggle-slider");
    if (slider) {
      slider.innerHTML = this.isEnabled ? imageIcon : timesIcon;
    }

    if (savedPosition) {
      if (
        savedPosition.right !== undefined &&
        savedPosition.bottom !== undefined
      ) {
        this.toggleButton.style.setProperty(
          "right",
          `${savedPosition.right}px`,
          "important"
        );
        this.toggleButton.style.setProperty(
          "bottom",
          `${savedPosition.bottom}px`,
          "important"
        );
        this.toggleButton.style.setProperty("left", "auto", "important");
        this.toggleButton.style.setProperty("top", "auto", "important");
      } else if (
        savedPosition.left !== undefined &&
        savedPosition.top !== undefined
      ) {
        this.toggleButton.style.setProperty(
          "left",
          `${savedPosition.left}px`,
          "important"
        );
        this.toggleButton.style.setProperty(
          "top",
          `${savedPosition.top}px`,
          "important"
        );
        this.toggleButton.style.setProperty("right", "auto", "important");
        this.toggleButton.style.setProperty("bottom", "auto", "important");
      }
    }
  }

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

      // Update SVG icon
      const imageIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" fill="currentColor"/></svg>`;
      const timesIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor"/></svg>`;
      const slider = button.querySelector(".toggle-slider");
      if (slider) {
        slider.innerHTML = this.isEnabled ? imageIcon : timesIcon;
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
    left = Math.max(
      viewportLeft + spacing,
      Math.min(left, viewportRight - popupWidth - spacing)
    );
    // Clamp top position - ensure footer doesn't overflow
    top = Math.max(
      viewportTop + spacing,
      Math.min(top, viewportBottom - popupHeight - spacing)
    );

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
      if (
        relatedTarget &&
        this.currentImage &&
        this.currentImage.contains(relatedTarget)
      ) {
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
    const title =
      this.originalTitle !== null ? this.originalTitle : img.title || "N/A";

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
    if (
      !hasTitleAttribute &&
      this.originalTitle !== null &&
      this.originalTitle !== ""
    ) {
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

  getSVGIcon(iconName) {
    const icons = {
      image: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" fill="currentColor"/></svg>`,
      link: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z" fill="currentColor"/></svg>`,
      copy: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z" fill="currentColor"/></svg>`,
      file: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" fill="currentColor"/></svg>`,
      tag: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M17.63 5.84C17.27 5.33 16.67 5 16 5L5 5.01C3.9 5.01 3 5.9 3 7.01v9.98c0 1.1.9 1.99 2 1.99L16 19c.67 0 1.27-.33 1.63-.84L22 12l-4.37-6.16z" fill="currentColor"/></svg>`,
      heading: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 4v3h5.5v12h3V7H19V4H5z" fill="currentColor"/></svg>`,
      expand: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" fill="currentColor"/></svg>`,
      code: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0L19.2 12l-4.6-4.6L16 6l6 6-6 6-1.4-1.4z" fill="currentColor"/></svg>`,
      weight: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 18 10.83 16.92 8H20v6z" fill="currentColor"/></svg>`,
      clock: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z" fill="currentColor"/></svg>`,
      download: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" fill="currentColor"/></svg>`,
      check: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="currentColor"/></svg>`,
      warning: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z" fill="currentColor"/></svg>`,
    };
    return icons[iconName] || "";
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
          ${this.getSVGIcon("image")}
          Image Inspector
        </h3>
      </div>
      <div class="fidp-card-content">
        <div class="fidp-data-row">
          <label style="color: #007bff">
            ${this.getSVGIcon("link")}
            Path:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedSrc}</span>
            <button class="fidp-copy-btn" data-copy="${escapedSrc}">
              ${this.getSVGIcon("copy")}
            </button>
          </div>
        </div>

        <div class="fidp-data-row">
          <label style="color: #7c3aed">
            ${this.getSVGIcon("file")}
            Name:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedName}</span>
            <button class="fidp-copy-btn" data-copy="${escapedName}">
              ${this.getSVGIcon("copy")}
            </button>
          </div>
        </div>

        <div class="fidp-data-row">
          <label style="color: #208142">
            ${this.getSVGIcon("tag")}
            Alt:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedAlt}</span>
            <button class="fidp-copy-btn" data-copy="${escapedAlt}">
              ${this.getSVGIcon("copy")}
            </button>
          </div>
        </div>

        <div class="fidp-data-row">
          <label style="color: #a83a3a">
            ${this.getSVGIcon("heading")}
            Title:
          </label>
          <div class="fidp-data-value">
            <span class="fidp-value-text">${escapedTitle}</span>
            <button class="fidp-copy-btn" data-copy="${escapedTitle}">
              ${this.getSVGIcon("copy")}
            </button>
          </div>
        </div>
      </div>

      <div class="fidp-card-footer">
        <div class="fidp-footer-row">
          <div class="fidp-footer-badge fidp-rendered-badge">
            ${this.getSVGIcon("expand")}
            <span class="fidp-badge-label">Rendered</span>
            <span class="fidp-badge-value"
              >${data.renderedSize} (${data.renderedAspectRatio})</span
            >
          </div>
          <div class="fidp-footer-badge fidp-intrinsic-ratio">
            ${this.getSVGIcon("expand")}
            <span class="fidp-badge-label">Intrinsic</span>
            <span class="fidp-badge-value"
              >${data.intrinsicSize} (${data.intrinsicAspectRatio})</span
            >
          </div>
          <div class="fidp-footer-badge fidp-copy-tag-badge fidp-rendered-ratio" data-tag="${this.generateImageTag(
            data,
            imgElement
          ).replace(/"/g, "&quot;")}">
            ${this.getSVGIcon("code")}
            <span class="fidp-badge-label">Copy Tag</span>
            <span class="fidp-badge-value">HTML</span>
          </div>
        </div>

        <div class="fidp-footer-row">
          <div class="fidp-footer-badge fidp-size-badge">
            ${this.getSVGIcon("weight")}
            <span class="fidp-badge-label">File Size</span>
            <span class="fidp-badge-value">${data.size}</span>
          </div>
          <div class="fidp-footer-badge fidp-intrinsic-badge">
            ${this.getSVGIcon("clock")}
            <span class="fidp-badge-label">Load Time</span>
            <span class="fidp-badge-value">${data.loadTime}</span>
          </div>
          <div class="fidp-footer-badge fidp-download-badge" data-src="${escapedSrc}">
            ${this.getSVGIcon("download")}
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
    button.innerHTML = this.getSVGIcon("check");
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
      ${this.getSVGIcon("warning")}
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
      ${this.getSVGIcon("check")}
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
      ${this.getSVGIcon("check")}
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
