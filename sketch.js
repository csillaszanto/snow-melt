let table;
let index = 0;
let lastChange = 0;
let duration = 1000; // 1 second per year
let snowHeights = [];
let years = [];
let currentScaleFactor = 1;
let currentSnowDepth = 0;

let startYear = 1931;

let snowflakes = [];
let noiseOffset = 0; // for moving snow surface

function preload() {
    table = loadTable('data/ogd-nime_dav_y.csv', 'csv', 'header');

    fontNormal = loadFont('/assets/QuattrocentoSans-Regular.ttf');
    fontBold = loadFont('/assets/QuattrocentoSans-Bold.ttf');
}

function setup() {
    createCanvas(540, 960);
    textAlign(RIGHT, TOP);
    textFont(fontBold);
    textSize(20);
    fill(0);

    // Extract year + snow height (only every 5th year)
    for (let r = 0; r < table.getRowCount(); r++) {
        let timestamp = table.getString(r, 'reference_timestamp');
        let year = int(timestamp.split('.')[2].split(' ')[0]);
        let snow = float(table.getString(r, 'hns000y0'));

        if (year >= startYear && year % 5 === 0) {  // ✅ only include every 5th year
            years.push(year);
            if (!isNaN(snow)) {
                snowHeights.push(snow);
            } else {
                snowHeights.push(-1);
            }
        }
    }

    // Create snowflakes
    for (let i = 0; i < 250; i++) {
        snowflakes.push(new Snowflake());
    }
}

function draw() {
    // background(135, 206, 235); // sky blue
    // Simulate the cold winter sky with a hint of sunshine
    drawSkyWithSunshine();

    // Draw snowstorm
    for (let flake of snowflakes) {
        flake.update();
        flake.display();
    }

    // Change year every second
    if (millis() - lastChange > duration) {
        lastChange = millis();
        index = (index + 1) % snowHeights.length;
    }

    // Target scale + snow depth
    let targetH = snowHeights[index];
    let targetScale = map(targetH, min(snowHeights), max(snowHeights), 0.4, 1.3);
    let targetSnowDepth = map(targetH, min(snowHeights), max(snowHeights), 0, 80);

    // Smoothly interpolate
    currentScaleFactor = lerp(currentScaleFactor, targetScale, 0.05);
    currentSnowDepth = lerp(currentSnowDepth, targetSnowDepth, 0.03);

    // Draw uneven snow ground
    noiseOffset += 0.005;
    drawUnevenSnow(currentSnowDepth, noiseOffset);

    // Draw snowman (rises with snow)
    push();
    translate(265, 710 - currentSnowDepth * 0.5);
    scale(1, currentScaleFactor);
    drawSnowman();
    pop();

    // Explanation
    // fill(46, 69, 109);
    fill(225, 225, 225);
    noStroke();

    textAlign(CENTER);
    textSize(32);
    textStyle(BOLD);
    text('The snowman is shrinking', width / 2, 113);

    // textAlign(RIGHT);
    textSize(22);

    // Display year
    text(years[index] + ': ', (width / 2) - 30, 200);

    // Display snow height in cm
    if (snowHeights[index] !== -1) {
        text(snowHeights[index] + ' cm', (width / 2) + 30, 200);
    } else {
        text('N/A', width - 25, 200);
    }

    // Explanation
    fill(46, 69, 109);
    textAlign(LEFT);
    textSize(16);
    textStyle(NORMAL);
    text('Davos, fresh snow annual total of daily measurements', 25, 720);
    // Data source
    text('Data Source: MeteoSwiss', 25, 740);
}

// --- Draw snow ground with noise-based surface ---
function drawUnevenSnow(depth, offset) {
    noStroke();
    // fill(255);
    fill(173, 216, 230, 180);
    beginShape();
    let baseY = 710 - depth;
    let noiseScale = 0.02;
    for (let x = 0; x <= width; x += 5) {
        let yOffset = noise(offset + x * noiseScale) * 20; // noise hills
        vertex(x, baseY + yOffset);
    }
    vertex(width, height);
    vertex(0, height);
    endShape(CLOSE);
}

// Function to draw the cold winter sky with a subtle sunshine effect
function drawSkyWithSunshine() {
    // Create the gradient for the sky
    /* for (let i = 0; i <= height; i++) {
      let inter = map(i, 0, height, 0, 1);
      let c = lerpColor(color(135, 206, 235), color(0, 51, 102), inter); // Gradual change from light to darker blue
      stroke(c);
      line(0, i, width, i);
    } */
    background(37, 116, 169);

    // Add the more realistic sunshine effect
    noFill();
    let sunshineColor = color(255, 223, 0, 180); // Light yellow with some transparency
    let lightX = width * 0.85; // Top-right corner (85% from the left)
    let lightY = height * 0.15; // Slightly down from the top
    let maxRadius = 200;

    // Draw the radial gradient for the sunlight with smoother edges and center intensity
    for (let r = maxRadius; r > 0; r -= 5) {
        let inter = map(r, 0, maxRadius, 0, 1);  // Gradually blend from yellow to transparent
        let c = lerpColor(sunshineColor, color(255, 255, 255, 0), inter); // Fade from yellow to white and transparent
        stroke(c);
        strokeWeight(1);  // Slightly thicker strokes for the effect
        ellipse(lightX, lightY, r * 2, r * 2);
    }

}

// --- Snowflake class (realistic wind & drift) ---
class Snowflake {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = random(-100, width + 100);
        this.y = random(-100, 0);
        this.z = random(0.5, 1.5); // depth factor
        this.size = this.z * random(2, 5);
        this.speedX = this.z * random(0.5, 2.0);
        this.speedY = this.z * random(1.0, 3.0);
        this.opacity = map(this.z, 0.5, 1.5, 100, 255);
    }

    update() {
        // Gentle wind swirl
        this.x += this.speedX + sin(frameCount * 0.01 + this.x * 0.01) * 0.5;
        this.y += this.speedY + cos(frameCount * 0.015 + this.y * 0.01) * 0.5;

        // Wrap around edges
        if (this.x > width + 50 || this.y > height + 50) {
            this.x = random(-100, 0);
            this.y = random(-50, 0);
        }
    }

    display() {
        noStroke();
        fill(255, this.opacity);
        ellipse(this.x, this.y, this.size);
    }
}

// --- Draw snowman ---
function drawSnowman() {
    // fill(255);
    /* ellipse(0, 0, 240, 240);
    ellipse(0, -160, 180, 180);
    ellipse(0, -300, 120, 120); */
    drawWinterEllipse(0, 0, 240, 240);
    drawWinterEllipse(0, -160, 180, 180);
    drawWinterEllipse(0, -300, 120, 120);

    // Eyes
    fill(0);
    ellipse(-20, -310, 16, 16);
    ellipse(20, -310, 16, 16);

    // Nose
    fill(255, 165, 0);
    triangle(0, -300, 0, -290, 60, -300);

    // Mouth
    fill(0);
    for (let i = -2; i <= 2; i++) ellipse(i * 12, -270, 8, 8);

    // Buttons
    for (let y = -200; y <= -80; y += 60) ellipse(0, y, 20, 20);

    // Arms
    stroke(50, 25, 0);
    strokeWeight(8);
    line(-90, -160, -200, -220);
    line(90, -160, 200, -220);

    // Hat
    noStroke();
    fill(0);
    rect(-50, -355, 100, 20);
    rect(-30, -410, 60, 60);
}

// Function to draw a realistic ellipse with a white center and a cold blue shine
function drawWinterEllipse(x, y, w, h) {
    // The size and position of the ellipse
    let maxRadius = Math.max(w, h) / 2;

    // Iterate through the ellipse's radii, creating a gradient effect
    for (let r = maxRadius; r > 0; r -= 3) {
        // Smooth transition from white to cold blue
        let inter = map(r, 0, maxRadius, 0, 1);
        let whiteColor = color(255); // Pure white for the center
        let blueColor = color(173, 216, 230, 180); // Light cold blue (light blue with some transparency)

        // Use lerpColor to gradually transition between white and blue
        let c = lerpColor(whiteColor, blueColor, inter);

        // Draw the ellipse with the calculated color at decreasing radii
        noStroke();
        fill(c);
        ellipse(x, y, r * 2, r * 2);
    }

}

/* function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - pow(-2 * x + 2, 3) / 2;
} */

function keyPressed() {
    if (key === 's') {
        saveGif('mySketch', 83);
    }
}
