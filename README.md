# Image Inspector

A browser extension that displays detailed image information on hover. Quickly inspect image paths, dimensions, file sizes, and metadata without leaving the page.

## Features

- **Instant Image Inspection**: Hover over any image to see its details
- **Comprehensive Data**: View path, filename, alt text, title, dimensions, aspect ratio, file size, and load time
- **Copy Functionality**: Copy any image property or the complete HTML tag with one click
- **Download Support**: Download images directly from the inspection panel
- **Draggable Interface**: Reposition the toggle button and inspection card anywhere on the page
- **Smart Positioning**: Inspection card automatically positions itself to stay within viewport
- **Performance Optimized**: Caches image data for faster subsequent inspections

## Installation

### Chrome / Edge / Brave

1. Download or clone this repository
2. Open your browser and navigate to the extensions page:
   - **Chrome**: `chrome://extensions/`
   - **Edge**: `edge://extensions/`
   - **Brave**: `brave://extensions/`
3. Enable "Developer mode" (toggle in the top-right corner)
4. Click "Load unpacked"
5. Select the extension directory
6. The extension is now installed and active

### Firefox

1. Download or clone this repository
2. Open Firefox and navigate to `about:debugging`
3. Click "This Firefox"
4. Click "Load Temporary Add-on"
5. Select the `manifest.json` file from the extension directory

## Usage

1. **Enable/Disable**: Click the floating toggle button in the bottom-right corner to enable or disable the extension
2. **Inspect Images**: When enabled, hover over any image on a webpage to see its details
3. **Copy Data**: Click the copy icon next to any property to copy it to your clipboard
4. **Copy HTML Tag**: Click the "Copy Tag" badge in the footer to copy the complete image HTML tag
5. **Download Image**: Click the "Download" badge to save the image to your device
6. **Reposition**: Drag the toggle button or inspection card to move them to your preferred location

## What Information is Displayed

- **Path**: Full URL or relative path to the image
- **Name**: Filename extracted from the path
- **Alt Text**: Alternative text attribute (if present)
- **Title**: Title attribute (if present)
- **Rendered Dimensions**: Display size in pixels and aspect ratio
- **Intrinsic Dimensions**: Original image size in pixels and aspect ratio
- **File Size**: Size of the image file
- **Load Time**: Time taken to fetch image metadata

## Requirements

- Chrome 88+ / Edge 88+ / Firefox 109+ / Brave (Chromium-based)
- No additional dependencies required

## Permissions

- **activeTab**: Required to access and inspect images on the current tab
- **storage**: Required to save extension settings (enabled/disabled state, button position)

## Development

The extension is built with vanilla JavaScript and uses:
- Manifest V3 (Chrome/Edge/Brave)
- Font Awesome icons (loaded from CDN)
- Chrome Storage API for persistence

## Version

**v1.0** - Initial release

## License

This project is open source and available for use and modification.

## Contributing

Contributions, issues, and feature requests are welcome!

## Support

If you encounter any issues or have suggestions, please open an issue on the repository.

