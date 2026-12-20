# CadenceLock — SCRIPT WARS 2026

A biometric-style keystroke-rhythm authenticator built with pure Vanilla HTML, CSS, and JavaScript for **Script Wars 2026 (Task #01)**. Instead of verifying only *what* passphrase you type, it verifies *how* you type it using high-resolution inter-key flight times measured with `performance.now()`.

**Live Demo:** https://scriptwars-cadencelock-omega.vercel.app/
**Repository:** https://narayan0105.github.io/Scriptwars-Cadencelock/

## Demo Video

https://github.com/user-attachments/assets/0383403e-5952-4408-855f-17167436c5f2

## Screenshots

<img width="1917" height="967" alt="Screenshot 2026-12-20 201736" src="https://github.com/user-attachments/assets/e538fad3-4e22-4dbd-b22a-62c587e836a6" />
<img width="1917" height="971" alt="Screenshot 2026-12-20 201754" src="https://github.com/user-attachments/assets/b77af525-f289-41dc-8fd5-c3ffafb1e139" />
<img width="1912" height="976" alt="Screenshot 2026-12-20 201838" src="https://github.com/user-attachments/assets/dd394ab8-c1fe-42e6-b47c-41224aed8125" />
<img width="1917" height="970" alt="Screenshot 2026-12-20 201857" src="https://github.com/user-attachments/assets/69ce9793-69d2-4b2e-bf24-bbb97482dbad" />

### 1. Dashboard & Enrollment Complete
Profile status **`ENROLLED`** (`3 / 3` rounds complete) and **`74%`** last match score, with the Authentication input ready to verify.

### 2. Strict MS Mode (`ACCESS DENIED`)
Correct passphrase (`NarayanSuthar`) verified in **Strict MS** mode, denied when the typing rhythm fell below the required threshold.

### 3. Normalized Mode (`ACCESS GRANTED`)
Same passphrase (`NarayanSuthar`) verified in **Normalized** mode, granted when the relative typing rhythm met the required threshold.

### 4. Keystroke Cadence & Audit Trail
Side-by-side **expected vs. actual** bar chart displaying inter-key timing intervals, along with the **Attempt History** log tracking recent verification attempts, modes, scores, and `GRANTED` / `DENIED` results.

## Run Locally
Open `index.html` in any modern web browser. No build tools, servers, or external dependencies are required.

## Features
- **3-Round Enrollment:** Captures a custom passphrase (minimum 4 characters, spaces allowed) across 3 consecutive runs, averages the inter-key intervals, and saves the profile in `localStorage`.
- **High-Resolution Timing:** Uses `performance.now()` instead of `Date.now()` to avoid clock-drift inaccuracies.
- **Verification & Tolerance Slider:** Compares live typing against the stored profile with a configurable `5%–60%` tolerance slider.
- **Two Comparison Modes:** Switch between **Strict MS Mode** (exact millisecond matching) and **Normalized Rhythm Mode** (relative speed shape).
- **Strict Input Hygiene:** Blocks `paste` and `drop`, ignores held-key repeats (`event.repeat`), skips modifier keys like `Shift`, and cleanly pops timestamps on `Backspace`.
- **Live Visual Cadence Chart:** Displays expected vs. actual timing bars for each inter-key interval.
- **Attempt History Log:** Records the last 5 authentication attempts with timestamps, mode, score, and `GRANTED` / `DENIED` status.
- **Responsive & Accessible:** Works cleanly across desktop and mobile screen sizes with keyboard-operable controls.

## Similarity Algorithm
For each inter-key interval, the application calculates:

js
intervalScore = Math.max(0, 100 * (1 - Math.abs(expected - actual) / Math.max(Math.abs(expected), 1)));


The final score is the arithmetic mean of all interval scores:

Strict MS Mode: Compares the original millisecond intervals directly.
Normalized Mode: Divides each interval by its own profile's mean interval first, so the relative rhythm shape matters more than overall typing speed.

The tolerance slider controls the maximum allowed percentage drop from 100%: an attempt passes when score >= 100 - tolerance. For example, at 25% tolerance, the minimum passing score is 75%.

README Questions

**Question 01 — Backspace, Shift, and Timestamp Synchronization**
      If I type 5 letters, hit Backspace twice, and then hold Shift for a capital letter, how does your keydown handler keep the timestamps synced with the actual text? Show me where you handle that in your code.
      In script.js, handleKeydown() keeps capture.chars and capture.times strictly 1:1 synced at all times:

          Ignoring held keys and modifier keys (Shift):
          if (event.repeat) { event.preventDefault(); return; } blocks repeated keydown events while a key is held down.
          if (event.key.length !== 1 || event.key === "Dead") return; ignores non-printable keys like Shift, CapsLock, Control, and Alt, so holding Shift never adds a timestamp. Only the resulting capital letter (length 1) is recorded once with performance.now().
          Popping both arrays on Backspace:
          if (event.key === "Backspace") {
            event.preventDefault();
            if (capture.chars.length) {
              capture.chars.pop();
              capture.times.pop();
              capture.lastTime = capture.times.length ? capture.times[capture.times.length - 1] : null;
              input.value = capture.chars.join("");
              onUpdate();
            }
            return;
          }

          
  Typing 5 letters pushes 5 entries to both capture.chars and capture.times. Pressing Backspace twice pops the last 2 entries from both arrays together, leaving exactly 3 characters and 3 matching timestamps. bindStrictInput() also blocks paste and drop events so text can never enter without corresponding keydown timestamps.

**Question 02 — Exact Score for 200ms vs. 300ms & Tolerance Slider**
      Open your scoring function. If the saved gap between two keys is 200ms and I type it in 300ms, what exact score does your code give me, and what changes when I drag the tolerance slider?
      In script.js, scoreAttempt() calculates each interval score using:

              const difference = Math.abs(ref - val) / Math.max(Math.abs(ref), 1);
              return Math.max(0, 100 * (1 - difference));
  For a saved gap of 200ms (ref = 200) and an actual gap of 300ms (val = 300) in Strict MS mode:

              difference = Math.abs(200 - 300) / Math.max(Math.abs(200), 1) = 100 / 200 = 0.5
              score = Math.max(0, 100 * (1 - 0.5)) = 50%

  (For a full passphrase, the final displayed score is the arithmetic mean across all inter-key intervals.)

**What changes when you drag the tolerance slider:**
      In finishVerification(), the slider sets the maximum allowed percentage drop from 100%:

              const tolerance = Number($("tolerance").value);
              const accepted = result.score >= 100 - tolerance;

  Dragging the tolerance slider up lowers the minimum passing threshold (and dragging it down raises it):

  At 25% tolerance, the minimum required score is 75% (100 - 25), so a 50% score results in ACCESS DENIED.
  At 50% tolerance (or higher), the minimum required score drops to 50% (100 - 50), so the same 50% score results in ACCESS GRANTED.

**Important Limitations**
      This is a challenge/demo implementation, not secure production authentication. A browser-local profile in localStorage can be modified by the user, and keystroke rhythm is not a cryptographically secure biometric factor. Use HTTPS and server-side authentication for any real access-control system
