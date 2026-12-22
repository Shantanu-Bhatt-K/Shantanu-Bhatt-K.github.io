const loadingBar = document.getElementById("loadingBar");
const game = document.getElementById("game");
const loaderOverlay = document.getElementById("loader-overlay");
const cards = document.querySelectorAll(".card");
const swipeLayout = window.matchMedia("(max-width: 1100px)");
const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

document.body.classList.add("loading");

setTimeout(() => {
  loadingBar.style.width = "100%";
}, 30);

setTimeout(() => {
  loaderOverlay.classList.add("fade-out");
  document.body.classList.remove("loading");
  game.style.display = "block";
  startGame();
  watchFans();
  setTimeout(() => {
    loaderOverlay.style.display = "none";
  }, 300);
}, 550);

// Deal each fan of cards when it first scrolls into view.
function watchFans() {
  const seen = new IntersectionObserver((entries) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      seen.unobserve(target);
      target.classList.add("fan-open");
      // Drop the dealing delay afterwards, so hover and flip respond at once.
      setTimeout(() => target.classList.add("settled"), 1100);
    });
  }, { threshold: 0.1 });
  document.querySelectorAll(".card-fan").forEach(fan => seen.observe(fan));
}

// Clips load only when they are about to play: on hover on wide screens,
// and when the card is in view on phones and tablets. The web project clip
// plays when it is in view on every screen.
// Each clip is drawn onto a canvas and its <video> never joins the page, so
// browsers such as Opera don't put their own pop-out buttons over it.
const clips = new Map();

function getClip(media) {
  if (clips.has(media)) return clips.get(media);
  const canvas = media.querySelector("canvas");
  if (!canvas) return null;

  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.src = canvas.dataset.video;

  const pen = canvas.getContext("2d");
  const nextFrame = video.requestVideoFrameCallback
    ? (draw) => video.requestVideoFrameCallback(draw)
    : (draw) => requestAnimationFrame(draw);
  let drawing = false;
  function draw() {
    if (video.readyState >= 2) {
      pen.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (!video.paused) media.classList.add("playing");
    }
    drawing = !video.paused;
    if (drawing) nextFrame(draw);
  }
  video.addEventListener("playing", () => {
    if (!drawing) draw();
  });

  clips.set(media, video);
  return video;
}
function playVideo(media) {
  const video = getClip(media);
  if (video) video.play().catch(() => {});
}
function stopVideo(media) {
  const video = clips.get(media);
  if (!video) return;
  video.pause();
  media.classList.remove("playing");
}

const inView = new IntersectionObserver((entries) => {
  entries.forEach(({ intersectionRatio, target }) => {
    if (lessMotion.matches) return;
    if (!swipeLayout.matches && target.closest(".card")) return;
    if (intersectionRatio >= 0.7) playVideo(target);
    else stopVideo(target);
  });
}, { threshold: [0, 0.7] });

document.querySelectorAll(".panel .media").forEach(media => inView.observe(media));

function setActive(card) {
  cards.forEach(c => {
    const on = c === card;
    c.classList.toggle("active", on);
    c.querySelector(".flip").setAttribute("aria-expanded", on);
  });
}

cards.forEach(card => {
  const media = card.querySelector(".media");
  inView.observe(media);
  card.addEventListener("mouseenter", () => { if (!swipeLayout.matches) playVideo(media); });
  card.addEventListener("mouseleave", () => { if (!swipeLayout.matches) stopVideo(media); });
  card.addEventListener("click", (e) => {
    if (swipeLayout.matches || e.target.closest("a")) return;
    e.stopPropagation();
    setActive(card.classList.contains("active") ? null : card);
  });
});

// Click outside a card, or press Escape, to turn it back.
document.body.addEventListener("click", (e) => {
  if (!e.target.closest(".card")) setActive(null);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") setActive(null);
});

function startGame() {
    const letters = {
      "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
      "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
      "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
      "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
      "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
      "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
      "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
      " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"]
    };
  
    let nameLines;
    if (game.clientWidth < 1000) {
      nameLines = ["SHANTANU", "BHATT"];
    } else {
      nameLines = ["SHANTANU BHATT"];
    }
    const isNarrow = game.clientWidth < 1000;
    const pixelSize = isNarrow
      ? Math.min(8, Math.floor(game.clientWidth / 50))   // smaller pixels for narrow layout
      : Math.min(10, Math.floor(game.clientWidth / 100));
    const spacing = 0;
    const ballSize = 12;
    const charWidth = 5 * (pixelSize + spacing);
    const charSpacing = 1 * (pixelSize + spacing);
    const spaceWidth = 3 * (pixelSize + spacing);

    // One source of truth for text layout, used by both the ball spawn and
    // generateTextPixels. Previously this block iterated `name`, which resolves
    // to window.name (an empty string), so the width it produced was always 0.
    const lineStride = 7 * (pixelSize + spacing) + pixelSize;
    const totalTextHeight = nameLines.length * lineStride;
    const textTop = (game.clientHeight - totalTextHeight) / 2;
  
    const pixels = [];
    let paddleX = game.clientWidth / 2 - 40;
    let paddleVX = 0;
    let paddleOffset = 0;
    let playerControl = false;
    let letGoTimer = 0;

    // The paddle plays by itself until someone takes it. Their game starts at
    // their first hit, and ends when they miss.
    let playing = false;
    let isOver = false;
    let score = 0;
    let idleTimer = 0;
    const POINTS_PER_BRICK = 10;
    const scoreText = document.getElementById("score");
    const overScreen = document.getElementById("game-over");
    const finalScore = document.getElementById("final-score");
    document.getElementById("replay").addEventListener("click", () => {
      resetGame();
      playing = true;
      showScore();
    });


  
    const paddle = createPaddle();
    const ball = createBall();
    let { vx, vy, ballX, ballY } = launchBall();
  
    generateTextPixels();

  
    // Mouse or finger: the paddle follows it anywhere over the game.
    // Swiping up or down still scrolls the page (touch-action in the CSS).
    game.addEventListener("pointerdown", takePaddle);
    game.addEventListener("pointermove", takePaddle);
    game.addEventListener("pointerleave", letGo);
    game.addEventListener("pointercancel", letGo);
  
    function createPaddle() {
      const paddle = document.createElement("div");
      paddle.className = "paddle";
      paddle.style.height =  `${ballSize}px`;
      game.appendChild(paddle);
      return paddle;
    }
  
    function createBall() {
      const ball = document.createElement("div");
      ball.className = "ball";
      ball.style.width = `${ballSize}px`;
      ball.style.height = `${ballSize}px`;
      game.appendChild(ball);
      return ball;
    }
  
    function launchBall() {
      const angle = -Math.PI * (0.25 + Math.random() * 0.5);
      const speed = 4;
      return {
        vx: speed * Math.cos(angle),
        vy: speed * Math.sin(angle),
        ballX: game.clientWidth / 2,
        ballY: Math.min(game.clientHeight - 30, textTop + totalTextHeight + 40)
      };
    }
  
    function takePaddle(e) {
      if (isOver) return;
      clearTimeout(letGoTimer);
      clearTimeout(idleTimer);
      playerControl = true;
      if (e.pointerType !== "mouse") game.classList.add("touched");
      const x = e.clientX - game.getBoundingClientRect().left - paddle.offsetWidth / 2;
      paddleX = Math.max(0, Math.min(game.clientWidth - paddle.offsetWidth, x));
      paddle.style.left = `${paddleX}px`;
    }

    // The paddle plays by itself again: at once when the mouse leaves, and
    // after a short wait on touch, so lifting a finger does not lose the ball.
    function letGo(e) {
      clearTimeout(letGoTimer);
      letGoTimer = setTimeout(() => {
        playerControl = false;
        paddleVX = 0;
        // Nobody has come back: end their game quietly.
        clearTimeout(idleTimer);
        if (!isOver) idleTimer = setTimeout(stopPlaying, 10000);
      }, e.pointerType === "mouse" ? 0 : 500);
    }

    function showScore() {
      scoreText.textContent = `Score ${score}`;
      scoreText.hidden = !playing;
      game.classList.toggle("playing", playing);  // hides the "Drag to play" hint
    }

    function stopPlaying() {
      playing = false;
      score = 0;
      showScore();
      game.classList.remove("touched");
    }

    function gameOver() {
      isOver = true;
      playerControl = false;
      clearTimeout(letGoTimer);
      finalScore.textContent = `Score ${score}`;
      scoreText.hidden = true;
      ball.hidden = true;
      overScreen.hidden = false;
      // Don't leave the name covered if nobody presses Replay.
      idleTimer = setTimeout(resetGame, 10000);
    }

    function resetGame() {
      clearTimeout(idleTimer);
      isOver = false;
      overScreen.hidden = true;
      ball.hidden = false;
      stopPlaying();
      pixels.forEach(p => p.remove());
      pixels.length = 0;
      generateTextPixels();
      paddleVX = 0;
      ({ vx, vy, ballX, ballY } = launchBall());
    }

    function generateTextPixels() {
      nameLines.forEach((line, lineIndex) => {
        let totalWidth = 0;
        for (let c of line) {
          totalWidth += (c === " ") ? spaceWidth : charWidth;
          totalWidth += charSpacing;
        }
        totalWidth -= charSpacing;
    
        let currentX = (game.clientWidth - totalWidth) / 2;
        const lineY = textTop + lineIndex * lineStride;
    
        for (let c of line) {
          const bitmap = letters[c] || letters[" "];
          const isSpace = c === " ";
          const width = isSpace ? spaceWidth : charWidth;
    
          if (!isSpace) {
            bitmap.forEach((row, y) => {
              [...row].forEach((bit, x) => {
                if (bit === "1") {
                  const px = document.createElement("div");
                  px.className = "pixel";
                  px.style.width = `${pixelSize}px`;
                  px.style.height = `${pixelSize}px`;
                  px.style.left = `${currentX + x * (pixelSize + spacing)}px`;
                  px.style.top = `${lineY + y * (pixelSize + spacing)}px`;
                  game.appendChild(px);
                  pixels.push(px);
                }
              });
            });
          }
    
          currentX += width + charSpacing;
        }
      });
    }
  
    
  
    // Pause the game while it is scrolled out of view.
    let gameVisible = true;
    new IntersectionObserver(([entry]) => { gameVisible = entry.isIntersecting; }).observe(game);

    // Phones refresh at different rates (60, 90 or 120 times a second), so
    // there the game runs at a steady 60 steps a second.
    const stepTime = isNarrow ? 1000 / 60 : 0;
    let lastTime = 0;
    let waiting = 0;

    function frame(now) {
      requestAnimationFrame(frame);
      if (!gameVisible || isOver) {
        lastTime = now;
        return;
      }
      if (!stepTime) {
        update();
        return;
      }
      waiting = Math.min(waiting + now - lastTime, 100);
      lastTime = now;
      while (waiting >= stepTime) {
        update();
        waiting -= stepTime;
      }
    }

    function update() {
      // Every brick is gone: put the name back.
      if (pixels.length === 0) generateTextPixels();

      ballX += vx;
      ballY += vy;
  
      if (ballX < 0) {
        ballX = 0;
        vx *= -1;
      } else if (ballX > game.clientWidth - ballSize) {
        ballX = game.clientWidth - ballSize;
        vx *= -1;
      }
      if (ballY < 0) vy *= -1;
  
      if (ballY > game.clientHeight - ballSize) {
        if (playing && playerControl) {
          gameOver();
          return;
        }
        ({ vx, vy, ballX, ballY } = launchBall());
      }
  
      const ballRect = {
        left: ballX,
        right: ballX + ball.offsetWidth,
        top: ballY,
        bottom: ballY + ball.offsetHeight
      };
  
      // Walk backwards so removing an element cannot skip the next one.
      // Collect every brick hit this frame and reflect once off their averaged
      // normal, rather than reflecting repeatedly and scrambling the direction.
      const ballCenterX = ballX + ball.offsetWidth / 2;
      const ballCenterY = ballY + ball.offsetHeight / 2;
      let normalX = 0;
      let normalY = 0;
      let hits = 0;

      for (let i = pixels.length - 1; i >= 0; i--) {
        const p = pixels[i];
        const pxX = parseFloat(p.style.left);
        const pxY = parseFloat(p.style.top);
        const pxW = p.offsetWidth;
        const pxH = p.offsetHeight;

        if (
          ballX + ball.offsetWidth > pxX &&
          ballX < pxX + pxW &&
          ballY + ball.offsetHeight > pxY &&
          ballY < pxY + pxH
        ) {
          normalX += ballCenterX - (pxX + pxW / 2);
          normalY += ballCenterY - (pxY + pxH / 2);
          hits++;

          game.removeChild(p);
          pixels.splice(i, 1);
        }
      }

      if (hits > 0) {
        const magnitude = Math.sqrt(normalX * normalX + normalY * normalY);
        if (magnitude > 0) {
          const speed = Math.sqrt(vx * vx + vy * vy);
          vx = (normalX / magnitude) * speed;
          vy = (normalY / magnitude) * speed;
          // Keep it moving up or down, so it can't bounce from side to side forever.
          if (Math.abs(vy) < speed * 0.25) {
            vy = (vy < 0 ? -1 : 1) * speed * 0.25;
            vx = Math.sign(vx) * Math.sqrt(speed * speed - vy * vy);
          }
        }
        if (playing && playerControl) {
          score += hits * POINTS_PER_BRICK;
          showScore();
        }
      }
  
      // The paddle is positioned by CSS `bottom`, so style.top is never set.
      // Derive its top directly instead of relying on parseFloat returning NaN.
      const paddleTop = game.clientHeight - paddle.offsetHeight - 10;
      const paddleRect = {
        left: paddleX,
        right: paddleX + paddle.offsetWidth,
        top: paddleTop,
        bottom: paddleTop + paddle.offsetHeight
      };
    if (
      ballRect.bottom >= paddleRect.top &&
      ballRect.right > paddleRect.left &&
      ballRect.left < paddleRect.right &&
      ballRect.top < paddleRect.bottom
    ) {
      if (playerControl && !playing) {
        playing = true;
        showScore();
      }
      paddleOffset = (Math.random() - 0.5) * 40;
      const paddleCenter = paddleX + paddle.offsetWidth / 2;
      const hitPos = (ballX + 6 - paddleCenter) / (paddle.offsetWidth / 2);
      const clamped = Math.max(-1, Math.min(1, hitPos));
      const maxBounceAngle = Math.PI / 3;
      const angle = clamped * maxBounceAngle;
      const speed = Math.sqrt(vx * vx + vy * vy);
      vx = speed * Math.sin(angle);
      vy = -Math.abs(speed * Math.cos(angle));
    }
  
      ball.style.left = ballX + "px";
      ball.style.top = ballY + "px";
  
      const stiffness = 0.05;
      const damping = 0.7;
  
      if (!playerControl) {
        const targetX = ballX + paddleOffset - paddle.offsetWidth / 2;
        let force = (targetX - paddleX) * stiffness;
        paddleVX = paddleVX * damping + force;
        paddleX += paddleVX;
        paddleX = Math.max(0, Math.min(game.clientWidth - paddle.offsetWidth, paddleX));
        paddle.style.left = `${paddleX}px`;
      }
    }
  
    requestAnimationFrame((now) => {
      lastTime = now;
      frame(now);
    });
  }
  