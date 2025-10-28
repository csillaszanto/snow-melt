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

let snowflakes = [];
let noiseOffset = 0; // for moving snow surface

// --- Intro & end sequence control ---
let isIntro = true;
let introPage = 0;
let introPageStartTime = 0;
let introPageAlpha = 0;
let introDone = false;

let isEnding = false;
let fadeOutProgress = 0;
let endPage = 0;
let endPageStartTime = 0;
let endPageAlpha = 0;
let endStartTime = 0;

// --- Custom intro & end page texts ---
const INTRO_PAGES = [
    // "Once upon a winter in Davos...",
    // "Where snowmen grew tall and winters stayed long."
    "Temperatures and sea levels \nare rising, ice masses are melting,\nand permafrost is thawing.",
    "Risks are increasing due to \nmore extreme weather:\n more hot days,\nheavier rainfall,\ndrier summers,\nwinters with less snow"
];

const END_PAGES = [
    "2024:\nThird warmest year in Switzerland\nsince records began in 1864",
    "Made as part of the \nFuture Fridays workshop, \nhosted by infogr8 and supported\n by the Data Visualization Society \n2025 October"
];


function preload() {
    table = loadTable('data/ogd-nime_dav_d_historical.csv', 'csv', 'header');
    fontNormal = loadFont('/assets/QuattrocentoSans-Regular.ttf');
    fontBold = loadFont('/assets/QuattrocentoSans-Bold.ttf');
}

function setup() {
    createCanvas(540, 960);
    textAlign(RIGHT, TOP);
    textFont(fontBold);
    textSize(20);
    fill(0);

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

    // Create snowflakes
    for (let i = 0; i < 250; i++) {
        snowflakes.push(new Snowflake());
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
    // --- Handle intro pages before animation starts ---
    if (isIntro) {
        background(37, 116, 169); // sky color

        if (introPageStartTime === 0) introPageStartTime = millis();
        let t = millis() - introPageStartTime;

        // --- Fade in (1s), hold (1s), fade out (1s) ---
        if (t < 2000) {
            introPageAlpha = map(t, 0, 2000, 0, 255);
        } else if (t < 4000) {
            introPageAlpha = 255;
        } else if (t < 5000) {
            introPageAlpha = map(t, 4000, 5000, 255, 0);
        } else {
            introPage++;
            introPageStartTime = 0;
            introPageAlpha = 0;
        }

        // --- Draw overlay background + text ---
        if (introPage < INTRO_PAGES.length) {
            let bgAlpha = map(introPageAlpha, 0, 255, 0, 180);
            fill(0, 40, 80, bgAlpha);
            noStroke();
            rect(0, 0, width, height);

            fill(255, introPageAlpha);
            textFont(fontBold);
            textSize(32);
            textAlign(CENTER, CENTER);

            textLeading(36); // sets spacing between lines (in pixels)

            text(INTRO_PAGES[introPage], width / 2, height / 2);
        }

        // --- When all intro pages done, pause 1s before animation ---
        if (introPage >= INTRO_PAGES.length) {
            if (!introDone) {
                introDone = true;
                introEndTime = millis(); // mark when intro finished
            }

            // still within 1-second pause
            if (millis() - introEndTime < 1000) {
                // keep background visible (sky only)
                fill(37, 116, 169);
                rect(0, 0, width, height);
                return; // stay paused
            }

            // After pause → start main animation
            isIntro = false;
            lastChange = millis(); // reset timer for snowman animation
        }

        // Stop here until intro done
        return;
    }


    drawSkyWithSunshine();

    for (let flake of snowflakes) {
        flake.update();
        flake.display();
    }

    // Change year every second
    if (!isEnding && millis() - lastChange > duration) {
        lastChange = millis();

        if (index < snowyDays.length - 1) {
            index++;
        } else {
            // reached final year → begin end sequence
            isEnding = true;
            endStartTime = millis();
        }
    }

    let targetDays = snowyDays[index];
    let targetScale = map(targetDays, min(snowyDays), max(snowyDays), 0.4, 1.3);
    let targetSnowDepth = map(targetDays, min(snowyDays), max(snowyDays), 0, 80);
    currentScaleFactor = lerp(currentScaleFactor, targetScale, 0.05);
    currentSnowDepth = lerp(currentSnowDepth, targetSnowDepth, 0.03);

    noiseOffset += 0.005;
    drawUnevenSnow(currentSnowDepth, noiseOffset);

    push();
    translate(265, 710 - currentSnowDepth * 0.5);
    scale(1, currentScaleFactor);
    drawSnowman();
    pop();

// --- Text overlays ---
    noStroke();
    textAlign(CENTER);

// --- Title ---
    textFont(fontBold);
    textSize(32);
    fill(255); // solid white for the main message
    text('The snowman is shrinking', width / 2, 113);

// --- Year and snowman days display ---
    textAlign(CENTER);

// Year: larger, bolder, semi-transparent white
    textFont(fontBold);
    textSize(26);
    fill(255, 255, 255, 230);
    text(years[index], width / 2, 200);

// Snowman days: smaller, lighter text below
    textFont(fontNormal);
    textSize(18);
    fill(255, 255, 255, 180);
    text(floor(snowyDays[index]) + ' snowman days', width / 2, 232);


// --- Footer section ---
    fill(46, 69, 109, 200); // slightly transparent dark blue for better layering
    textAlign(LEFT);
    textSize(16);
    textFont(fontNormal);

// --- Wrapped footer text (respects right margin) ---
    textWrap(WORD);
    let footerText = 'Davos, median of last ' + MEDIAN_WINDOW +
        ' years — days with ≥ ' + SNOW_THRESHOLD +
        ' cm (enough to build a snowman)';
    text(footerText, 25, 720, width - 50);  // 50px right margin

// --- Data source (full opacity to distinguish it) ---
    fill(46, 69, 109);
    textWrap(CHAR);
    text('Data Source: MeteoSwiss', 25, 770);

    // --- Handle end sequence ---
    if (isEnding) {
        let elapsed = millis() - endStartTime;

        // Pause for 1 second before fade
        if (elapsed > 1000 && fadeOutProgress < 255) {
            fadeOutProgress += 3; // adjust fade speed here
        }

        // Fade overlay (fade to just the sky)
        if (fadeOutProgress > 0) {
            fill(37, 116, 169, fadeOutProgress); // same as your sky color
            noStroke();
            rect(0, 0, width, height);
        }

        // When fully faded, start showing end pages
        if (fadeOutProgress >= 255 && endPage < END_PAGES.length) {
            if (endPageStartTime === 0) endPageStartTime = millis();

            let t = millis() - endPageStartTime;

            // Fade-in, hold, fade-out (3 seconds total)
            if (t < 1000) {
                endPageAlpha = map(t, 0, 1000, 0, 255);
            } else if (t < 3000) {
                endPageAlpha = 255;
            } else if (t < 4000) {
                endPageAlpha = map(t, 3000, 4000, 255, 0);
            } else {
                endPage++;
                endPageStartTime = 0;
                endPageAlpha = 0;
            }

            // --- Gentle background fade for message readability ---
            if (endPage < END_PAGES.length) {
                let bgAlpha = map(endPageAlpha, 0, 255, 0, 150); // linked to text fade
                fill(0, 40, 80, bgAlpha); // deep navy blue, semi-transparent
                noStroke();
                rect(0, 0, width, height);

                // --- Draw message text ---
                fill(255, endPageAlpha);
                textFont(fontBold);
                textSize(32);
                textAlign(CENTER, CENTER);
                text(END_PAGES[endPage], width / 2, height / 2);
            }
        }

        // When all pages done → stop loop
        if (fadeOutProgress >= 255 && endPage >= END_PAGES.length) {
            noLoop();
            print('End sequence complete');
        }
    }


}

// --- Draw uneven snow ground ---
function drawUnevenSnow(depth, offset) {
    noStroke();
    fill(173, 216, 230, 180);
    beginShape();
    let baseY = 710 - depth;
    let noiseScale = 0.02;
    for (let x = 0; x <= width; x += 5) {
        let yOffset = noise(offset + x * noiseScale) * 20;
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
    let maxRadius = 200;
    for (let r = maxRadius; r > 0; r -= 5) {
        let inter = map(r, 0, maxRadius, 0, 1);
        let c = lerpColor(sunshineColor, color(255, 255, 255, 0), inter);
        stroke(c);
        strokeWeight(1);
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
    if (key === 's') saveGif('mySketch', 32);
}
