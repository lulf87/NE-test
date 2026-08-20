# Page Dependency Trees

## Platform mode selection

Entry: `index.html#modeSelection`

Dependencies:

- `index.html`
  - `styles/main.css`
  - `styles/platform.css`
  - `assets/icon.png`
  - `js/platform.js`
    - `js/main.js` (thermal lifecycle exports)
    - `js/impedance/impedanceApp.js`
    - `js/utils.js`

## Thermal-effect test workspace

Entry: `index.html#thermalWorkspace`

Dependencies:

- `index.html`
  - `styles/main.css`
  - `styles/platform.css`
  - `assets/icon.png`
  - `assets/fonts/NotoSansSC-Regular.ttf`
  - `js/main.js`
    - `js/serial.js`
    - `js/protocol.js`
    - `js/utils.js`
    - `js/heatmap.js`
    - `js/heatmap3d.js`
    - `js/report.js`
      - `js/pdfFont.js`
      - `js/heatmapReportRenderer.js`
    - `js/debugMode.js`
      - `js/debugDataParser.js`
      - `js/debugDataGenerator.js`
      - `js/debugPlayback.js`
    - `js/temperatureRise.js`

## Impedance test workspace

Entry: `index.html#impedanceWorkspace`

Dependencies:

- `index.html`
  - `styles/main.css`
  - `styles/platform.css`
  - `assets/icon.png`
  - `js/platform.js`
    - `js/impedance/impedanceApp.js`
      - `js/utils.js`
      - `js/impedance/domain.js`
      - `js/impedance/chart.js`
      - `js/impedance/hardwareAdapter.js`
      - `js/impedance/mockDeviceAdapter.js`
        - `js/impedance/domain.js`
      - `js/impedance/sweepController.js`
        - `js/impedance/domain.js`
        - `js/impedance/stateMachine.js`
        - `js/impedance/mockDeviceAdapter.js`
      - `js/impedance/stateMachine.js`

### Actual rendered branch

The impedance target is static semantic markup at `index.html:427:639`. It is revealed by `js/platform.js` when `mode=impedance` or the user chooses the impedance mode card. With `impedanceDebug=1`, `ImpedanceApp` binds `MockImpedanceDeviceAdapter`; otherwise it binds the fail-closed `UnconfiguredHardwareAdapter`. Responsive layout is CSS-only through `styles/platform.css` media queries.
