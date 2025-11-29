let table;
let index = 0;
let lastChange = 0;
let duration = 1000; // 1 second per year
let snowyDays = [];
let years = [];
let currentScaleFactor = 1;
let currentSnowDepth = 0;

let startYear = 1867; // dataset goes far back
const SNOW_THRESHOLD = 10; // cm threshold for a "snowy day"
const MEDIAN_WINDOW = 15;   // years included for median calculation

// Original canvas dimensions for scaling reference
const ORIGINAL_WIDTH = 540;
const ORIGINAL_HEIGHT = 840;
let scaleFactor = 1; // Will be calculated based on current canvas size

let snowflakes = [];
let noiseOffset = 0; // for moving snow surface

let dataSelector;
let currentDataSource = 'data/ogd-nime_dav_d_historical.csv';
let isPlaying = true; // Animation state

// Control buttons
let playBtn, pauseBtn, backBtn, forwardBtn;

// Data source configuration
const dataSources = {
    'data/ogd-nime_dav_d_historical.csv': 'Davos',
    'data/ogd-nime_gve_d_historical.csv': 'Geneva',
    'data/ogd-nime_cdf_d_historical.csv': 'La Chaux-de-Fonds',
    'data/ogd-nime_klo_d_historical.csv': 'Kloten',
    'data/ogd-nime_srn_d_historical.csv': 'Sarnen',
    'data/ogd-nime_stg_d_historical.csv': 'St. Gallen'
};

function preload() {
    table = loadTable(currentDataSource, 'csv', 'header');
    fontNormal = loadFont('/assets/QuattrocentoSans-Regular.ttf');
    fontBold = loadFont('/assets/QuattrocentoSans-Bold.ttf');
}

function setup() {
    // Responsive canvas sizing
    let canvasWidth = min(540, windowWidth - 40); // Max 540px or window width minus padding
    let canvasHeight = canvasWidth * (840 / 540); // Maintain aspect ratio
    
    let content = createCanvas(canvasWidth, canvasHeight);
    
    // Calculate scale factor for responsive elements
    scaleFactor = width / ORIGINAL_WIDTH;

    let wrapper = select('.main-content');
    wrapper.child(content);

    textAlign(RIGHT, TOP);
    textFont(fontBold);
    textSize(20 * scaleFactor);
    fill(0);

    // Create dropdown selector
    createDataSelector();

    // Process initial data
    processData();

    // Create snowflakes
    for (let i = 0; i < 250; i++) {
        snowflakes.push(new Snowflake());
    }
}

function createDataSelector() {
    let instructionArea = select('.instruction-area');
    
    // Create container elements for grid layout
    let leftControls = createDiv();
    leftControls.class('control-column left-controls');
    
    let centerControls = createDiv();
    centerControls.class('control-column center-controls');
    
    let rightControls = createDiv();
    rightControls.class('control-column right-controls');
    
    // Left column - Pause and Back buttons
    pauseBtn = createButton('⏸ Pause');
    pauseBtn.class('control-btn pause-btn');
    pauseBtn.mousePressed(onPausePressed);
    leftControls.child(pauseBtn);
    
    backBtn = createButton('◀ -5 years');
    backBtn.class('control-btn back-btn');
    backBtn.mousePressed(onBackPressed);
    leftControls.child(backBtn);
    
    // Center column - Label and Dropdown
    let label = createP('Select location:');
    label.class('selector-label');
    centerControls.child(label);
    
    dataSelector = createSelect();
    dataSelector.class('data-selector');
    
    // Add options
    for (let [filepath, displayName] of Object.entries(dataSources)) {
        dataSelector.option(displayName, filepath);
    }
    
    // Set current selection
    dataSelector.selected(currentDataSource);
    centerControls.child(dataSelector);
    
    // Handle selection change
    dataSelector.changed(onDataSourceChange);
    
    // Right column - Play and Forward buttons
    playBtn = createButton('▶ Play');
    playBtn.class('control-btn play-btn');
    playBtn.mousePressed(onPlayPressed);
    rightControls.child(playBtn);
    
    forwardBtn = createButton('+5 years ▶');
    forwardBtn.class('control-btn forward-btn');
    forwardBtn.mousePressed(onForwardPressed);
    rightControls.child(forwardBtn);
    
    // Add all columns to instruction area
    instructionArea.child(leftControls);
    instructionArea.child(centerControls);
    instructionArea.child(rightControls);
}

function onDataSourceChange() {
    let selectedPath = dataSelector.value();
    
    if (selectedPath !== currentDataSource) {
        currentDataSource = selectedPath;
        
        // Reset animation state
        index = 0;
        lastChange = millis();
        currentScaleFactor = 1;
        currentSnowDepth = 0;
        snowyDays = [];
        years = [];
        isPlaying = true; // Resume playing with new data
        
        // Load new data
        loadTable(currentDataSource, 'csv', 'header', (newTable) => {
            table = newTable;
            processData();
        });
    }
}

// Button event handlers
function onPlayPressed() {
    isPlaying = true;
    lastChange = millis(); // Reset timer to prevent immediate jump
}

function onPausePressed() {
    isPlaying = false;
}

function onBackPressed() {
    isPlaying = false;
    if (index > 0) {
        index--;
        lastChange = millis();
    }
}

function onForwardPressed() {
    isPlaying = false;
    if (snowyDays.length > 0 && index < snowyDays.length - 1) {
        index++;
        lastChange = millis();
    }
}

function processData() {
    // Clear existing data
    snowyDays = [];
    years = [];
    
    // --- Calculate number of snowy days per year ---
    let yearlyCounts = {};

    for (let r = 0; r < table.getRowCount(); r++) {
        let timestamp = table.getString(r, 'reference_timestamp');
        let snowStr = table.getString(r, 'hto000d0');
        if (!timestamp) continue;

        let yearPart = timestamp.split('.')[2];
        if (!yearPart) continue;
        let year = int(yearPart.split(' ')[0]);
        if (isNaN(year) || year < startYear) continue;

        let snow = float(snowStr);
        if (!isNaN(snow)) {
            if (!yearlyCounts[year]) yearlyCounts[year] = 0;
            if (snow >= SNOW_THRESHOLD) {
                yearlyCounts[year]++;
            }
        }
    }

    // --- Compute rolling medians ---
    let allYears = Object.keys(yearlyCounts).map(y => int(y)).sort((a, b) => a - b);

    for (let year of allYears) {
        if (year >= startYear && year % 5 === 0) {
            let windowYears = [];
            for (let y = year - MEDIAN_WINDOW + 1; y <= year; y++) {
                if (yearlyCounts[y] !== undefined) {
                    windowYears.push(yearlyCounts[y]);
                }
            }
            let medianVal = calcMedian(windowYears);
            years.push(year);
            snowyDays.push(medianVal);
        }
    }
}

// --- Helper: median ---
function calcMedian(arr) {
    if (!arr || arr.length === 0) return 0;
    let sorted = [...arr].sort((a, b) => a - b);
    let mid = floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function draw() {
    drawSkyWithSunshine();

    for (let flake of snowflakes) {
        flake.update();
        flake.display();
    }

    if (snowyDays.length > 0) {
        // Only auto-advance if playing
        if (isPlaying && millis() - lastChange > duration) {
            lastChange = millis();
            index = (index + 1) % snowyDays.length;
        }

        let targetDays = snowyDays[index];
        let targetScale = map(targetDays, min(snowyDays), max(snowyDays), 0.4, 1.3);
        let targetSnowDepth = map(targetDays, min(snowyDays), max(snowyDays), 0, 80);
        currentScaleFactor = lerp(currentScaleFactor, targetScale, 0.05);
        currentSnowDepth = lerp(currentSnowDepth, targetSnowDepth, 0.03);

        noiseOffset += 0.005;
        drawUnevenSnow(currentSnowDepth, noiseOffset);

        push();
        translate(265 * scaleFactor, (710 - currentSnowDepth * 0.5) * scaleFactor);
        scale(scaleFactor, currentScaleFactor * scaleFactor);
        drawSnowman();
        pop();

        // --- Text overlays ---
        noStroke();
        textAlign(CENTER);

        // --- Title ---
        textFont(fontBold);
        textSize(32 * scaleFactor);
        fill(255); // solid white for the main message
        text('The snowman is shrinking', width / 2, 113 * scaleFactor);

        // --- Year and snowman days display ---
        textAlign(CENTER);

        // Year: larger, bolder, semi-transparent white
        textFont(fontBold);
        textSize(26 * scaleFactor);
        fill(255, 255, 255, 230);
        text(years[index], width / 2, 200 * scaleFactor);

        // Snowman days: smaller, lighter text below
        textFont(fontNormal);
        textSize(18 * scaleFactor);
        fill(255, 255, 255, 180);
        text(floor(snowyDays[index]) + ' snowman days', width / 2, 232 * scaleFactor);

        // --- Footer section ---
        fill(46, 69, 109, 200); // slightly transparent dark blue for better layering
        textAlign(LEFT);
        textSize(16 * scaleFactor);
        textFont(fontNormal);

        // --- Wrapped footer text (respects right margin) ---
        textWrap(WORD);
        
        // Get location name from current data source
        let locationName = dataSources[currentDataSource] || 'Unknown';
        
        let footerText = locationName + ', median of last ' + MEDIAN_WINDOW +
            ' years — days with ≥ ' + SNOW_THRESHOLD +
            ' cm (enough to build a snowman)';
        text(footerText, 25 * scaleFactor, 760 * scaleFactor, width - 50 * scaleFactor);
    }
}

// --- Draw uneven snow ground ---
function drawUnevenSnow(depth, offset) {
    noStroke();
    fill(173, 216, 230, 180);
    beginShape();
    let baseY = (710 - depth) * scaleFactor;
    let noiseScale = 0.02;
    let step = 5 * scaleFactor;
    for (let x = 0; x <= width; x += step) {
        let yOffset = noise(offset + x * noiseScale) * 20 * scaleFactor;
        vertex(x, baseY + yOffset);
    }
    vertex(width, height);
    vertex(0, height);
    endShape(CLOSE);
}

function drawSkyWithSunshine() {
    background(37, 116, 169);
    noFill();
    let sunshineColor = color(255, 223, 0, 180);
    let lightX = width * 0.85;
    let lightY = height * 0.15;
    let maxRadius = 200 * scaleFactor;
    let step = 5 * scaleFactor;
    for (let r = maxRadius; r > 0; r -= step) {
        let inter = map(r, 0, maxRadius, 0, 1);
        let c = lerpColor(sunshineColor, color(255, 255, 255, 0), inter);
        stroke(c);
        strokeWeight(1 * scaleFactor);
        ellipse(lightX, lightY, r * 2, r * 2);
    }
}

class Snowflake {
    constructor() { this.reset(); }
    reset() {
        this.x = random(-100, width + 100);
        this.y = random(-100, 0);
        this.z = random(0.5, 1.5);
        this.size = this.z * random(2, 5);
        this.speedX = this.z * random(0.5, 2.0);
        this.speedY = this.z * random(1.0, 3.0);
        this.opacity = map(this.z, 0.5, 1.5, 100, 255);
    }
    update() {
        this.x += this.speedX + sin(frameCount * 0.01 + this.x * 0.01) * 0.5;
        this.y += this.speedY + cos(frameCount * 0.015 + this.y * 0.01) * 0.5;
        if (this.x > width + 50 || this.y > height + 50) this.reset();
    }
    display() {
        noStroke();
        fill(255, this.opacity);
        ellipse(this.x, this.y, this.size);
    }
}

function drawSnowman() {
    drawWinterEllipse(0, 0, 240, 240);
    drawWinterEllipse(0, -160, 180, 180);
    drawWinterEllipse(0, -300, 120, 120);
    fill(0);
    ellipse(-20, -310, 16, 16);
    ellipse(20, -310, 16, 16);
    fill(255, 165, 0);
    triangle(0, -300, 0, -290, 60, -300);
    fill(0);
    for (let i = -2; i <= 2; i++) ellipse(i * 12, -270, 8, 8);
    for (let y = -200; y <= -80; y += 60) ellipse(0, y, 20, 20);
    stroke(50, 25, 0);
    strokeWeight(8);
    line(-90, -160, -200, -220);
    line(90, -160, 200, -220);
    noStroke();
    fill(0);
    rect(-50, -355, 100, 20);
    rect(-30, -410, 60, 60);
}

function drawWinterEllipse(x, y, w, h) {
    let maxRadius = Math.max(w, h) / 2;
    for (let r = maxRadius; r > 0; r -= 3) {
        let inter = map(r, 0, maxRadius, 0, 1);
        let whiteColor = color(255);
        let blueColor = color(173, 216, 230, 180);
        let c = lerpColor(whiteColor, blueColor, inter);
        noStroke();
        fill(c);
        ellipse(x, y, r * 2, r * 2);
    }
}

function keyPressed() {
    if (key === 's') saveGif('mySketch', 83);
}

// Handle window resize for responsive canvas
function windowResized() {
    let canvasWidth = min(540, windowWidth - 40);
    let canvasHeight = canvasWidth * (840 / 540);
    resizeCanvas(canvasWidth, canvasHeight);
    
    // Recalculate scale factor when window is resized
    scaleFactor = width / ORIGINAL_WIDTH;
}
