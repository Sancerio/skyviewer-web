# SkyViewer Web

Point your phone at the sky to explore stars and planets through your camera.
Free and open source. No install or account required.

**[Try SkyViewer →](https://sancerio.github.io/skyviewer-web/)** · [Explore Rigel over Adelaide](https://sancerio.github.io/skyviewer-web/#adelaide)

## Is it for you?

- **Explore** 5,044 catalog stars, the Sun, Moon and seven planets at the current time.
- **Find objects** by name, constellation or HIP number. Filter to objects above the horizon, then follow the arrow or center the map.
- **Point your phone** to use automatic location and compass alignment on supported devices.
- **Browse by city** without camera, motion or GPS access. Search over 7,000 places by city or country. Pinch to zoom, drag to pan and tap a marker or label.
- **Plan ahead** with the map clock. Choose a date and time. For a target below the horizon, try the suggested preview. Step through the preview an hour at a time or return to now. Times use your device’s time zone.

AR needs a rear camera, motion sensors and HTTPS. Labels show calculated positions,
not image recognition or visibility forecasts. **Outdoor iPhone/Android alignment
accuracy is not yet verified.** The Milky Way is an optional background layer.
The app does not track satellites or control telescopes.

## See it in use

[![Rigel and the stars of Orion over Adelaide](docs/media/sky-orion-desktop.jpg)](https://sancerio.github.io/skyviewer-web/#adelaide)

| Explore the map                                                                                                            | Find the Moon                                                                                                         | Preview another hour                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/media/sky-map-mobile.jpg" width="240" alt="Sky map showing the stars of Perseus and the northeast horizon"> | <img src="docs/media/sky-moon-mobile.jpg" width="240" alt="The Moon centered above the western horizon in Singapore"> | <img src="docs/media/sky-orion-mobile.jpg" width="240" alt="Rigel selected with controls to step back or forward an hour"> |

[Welcome screen](docs/media/sky-welcome-desktop.jpg) · [Earlier 17-second walkthrough](docs/media/skyviewer-navigation.mp4) · [Capture details](docs/media/README.md)

## Get started

1. Tap **Start stargazing** on a phone to identify stars through the camera. For the interactive map, choose **Explore without camera**, then pick a city or enter coordinates. Desktop browsers put the map first.
2. Use **Find an object** or tap a star for details. Tap a constellation name on the map to browse its stars. The compass resets your view to north. In **Sky display**, toggle the Milky Way or try City, Suburbs or Dark sky for different star densities. On desktop, use / to search, arrow keys to pan, the wheel or +/− to zoom, 0 to reset zoom and Home to face north.
3. Tap **Map** to stop the camera and pan by hand. **Camera** always returns to the current time. Close the view to stop. Backgrounding or locking your phone also stops capture. Tap **Resume stargazing** to continue.

Returning visitors see **Open camera**. iPhone Home Screen launches may still ask
for permissions again; iOS controls consent. Use **Help with access** for recovery.
[Permissions guide](docs/PERMISSIONS.md).

**Never aim binoculars or a telescope at the Sun using this app.**

## Line up the camera

If a label is off, tap **Align** and choose the Moon or another bright object
you can identify. Put the real object in the ring, hold still, then tap
**Align**. SkyViewer hides the simulated markers while you aim.

- If objects near the edges still look off, choose **Measure lens width** and put the same object in the second ring at 1×.
- To check the result, choose another bright object in **Align**. With the real object centered, **Label to center** shows how far the calculated direction is from the center. Close the sheet to keep your adjustment.
- **Align → Reset alignment and lens** clears the adjustment. Changing place or ending the camera session also clears it.

The compass estimate comes from your phone when available. A small number
alone cannot tell you whether a label matches the sky. If tracking stops,
move the phone gently or tap **Retry motion**.

## Take the sky offline

Open SkyViewer online and wait for **Ready offline** before heading out. Tap
**Install** for your browser’s instructions. On iPhone, open the link in Safari,
tap **Share → Add to Home Screen**, then open the new icon while still online
and check for **Ready offline** there too.

Without a signal, choose **Explore without camera** and search for a city or
enter coordinates. The star map, object search and time controls work locally.
Browsers can clear saved files, so check the status before each trip. To pick
up an update, close all SkyViewer windows and reopen while connected.

## Privacy and saved places

No backend, analytics, microphone, recording or camera uploads. Calculations run
on your device. Display preferences are remembered; GPS coordinates are not saved
across launches unless you opt into **Sky display → Save observing place**.
A saved place is fixed, not live GPS: use **Use current location** after travelling,
or **Forget saved place** to remove it. Browser storage may be cleared or unavailable.
Hosting and OS location services have their own privacy policies.

## Run and verify

Use Node.js 24.22.1 or later in the 24.x series.

```sh
npm ci
npm run dev
npm test
npm run build
```

Phone camera access needs HTTPS; plain HTTP on a LAN is not enough.
For Linux browser tests:

```sh
npx playwright install --with-deps chromium webkit
npm run test:e2e
```

Use a managed browser on macOS. Automated camera/sensor tests are synthetic;
[Camera AR](docs/CAMERA_AR.md) and [permissions](docs/PERMISSIONS.md) describe current
behavior and remaining physical-device checks. Older scope/verification docs are historical.

## Data and license

Built with React, TypeScript, Vite, Canvas 2D, Astronomy Engine and offline WMM2025.
[Contribute](CONTRIBUTING.md) · [Technical limits](docs/CAMERA_AR.md)

Code: [MIT](LICENSE). Catalog: BSD-3-Clause with [data credits](docs/DATA.md).
WMM2025 attribution: [Camera AR](docs/CAMERA_AR.md).
[Dependency and font notices](public/THIRD_PARTY_NOTICES.txt).
Independent of similarly named commercial apps.
