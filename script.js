(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = "cadencelock_profile_v1";
  const HISTORY_KEY = "cadencelock_history_v1";
  const state = { profile: null, round: 0, phrase: "", capture: null, mode: "strict", history: [] };

  const enrollPhrase = $("enrollPhrase");
  const enrollInput = $("enrollInput");
  const verifyInput = $("verifyInput");

  function loadSavedData() {
    try {
      state.profile = JSON.parse(localStorage.getItem(STORAGE_KEY));
      state.history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
      if (state.profile && (!Array.isArray(state.profile.intervals) || !state.profile.phrase)) state.profile = null;
    } catch { state.profile = null; state.history = []; }
    updateDashboard();
    renderHistory();
    verifyInput.disabled = !state.profile;
    $("clearVerify").disabled = !state.profile;
    if (state.profile) {
      $("profileStatus").textContent = "ENROLLED";
      $("profileHint").textContent = "Rhythm profile loaded from this browser";
      $("resultTitle").textContent = "READY TO VERIFY";
      $("resultText").textContent = "Type your passphrase to check your rhythm.";
    }
  }

  function updateDashboard() {
    $("roundMetric").innerHTML = `${state.round} <em>/ 3</em>`;
    $("roundCount").textContent = `${state.round} / 3 COMPLETE`;
    $("roundProgress").style.width = `${state.round / 3 * 100}%`;
    $("roundLabel").textContent = state.round < 3 ? `ROUND ${state.round + 1} OF 3` : "ENROLLMENT COMPLETE";
    $("enrollNext").textContent = state.round < 3 ? (state.round === 0 ? "START ENROLLMENT →" : "START NEXT ROUND →") : "PROFILE ENROLLED ✓";
    $("enrollNext").disabled = state.round >= 3 || !enrollPhrase.value.trim();
  }

  function getIntervals(times) {
    return times.slice(1).map((time, index) => time - times[index]);
  }

  function averageProfiles(profiles) {
    const length = profiles[0].length;
    return Array.from({ length }, (_, i) =>
      profiles.reduce((sum, profile) => sum + profile[i], 0) / profiles.length
    );
  }

  function startCapture(input, mode) {
    const capture = { chars: [], times: [], lastTime: null, mode, started: false };
    input.value = "";
    input.disabled = false;
    input.focus();
    input.dataset.capture = mode;
    return capture;
  }

  function handleKeydown(event, input, capture, onUpdate, onComplete) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      if (["v", "x"].includes(event.key.toLowerCase())) event.preventDefault();
      return;
    }
    if (event.repeat) { event.preventDefault(); return; }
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
    if (event.key === "Enter") {
      event.preventDefault();
      if (capture.chars.length === capture.expectedLength) onComplete();
      return;
    }
    if (event.key.length !== 1 || event.key === "Dead") return;
    if (capture.chars.length >= capture.expectedLength) { event.preventDefault(); return; }
    // Only printable characters are recorded. Shift itself is not a character.
    const now = performance.now();
    capture.chars.push(event.key);
    capture.times.push(now);
    capture.lastTime = now;
    input.value = capture.chars.join("");
    event.preventDefault();
    onUpdate();
    if (capture.chars.length === capture.expectedLength) onComplete();
  }

  function bindStrictInput(input, capture, onUpdate, onComplete) {
    const keyHandler = event => handleKeydown(event, input, capture, onUpdate, onComplete);
    const pasteHandler = event => event.preventDefault();
    const dropHandler = event => event.preventDefault();
    input.addEventListener("keydown", keyHandler);
    input.addEventListener("paste", pasteHandler);
    input.addEventListener("drop", dropHandler);
    return () => {
      input.removeEventListener("keydown", keyHandler);
      input.removeEventListener("paste", pasteHandler);
      input.removeEventListener("drop", dropHandler);
    };
  }

  let removeEnrollListeners = null;
  let removeVerifyListeners = null;

  enrollPhrase.addEventListener("input", updateDashboard);
  $("enrollNext").addEventListener("click", () => {
    if (state.round >= 3) return;
    const phrase = enrollPhrase.value;
    if (phrase.trim().length < 4) { $("enrollFeedback").textContent = "Please enter at least 4 characters."; return; }
    if (state.round > 0 && phrase !== state.phrase) { $("enrollFeedback").textContent = "Passphrase changed. Reset enrollment to use a new one."; return; }
    state.phrase = phrase;
    state.capture = startCapture(enrollInput, "enroll");
    state.capture.expectedLength = phrase.length;
    $("enrollInput").placeholder = `Type "${phrase}"`;
    $("enrollPrompt").textContent = `ROUND ${state.round + 1} · TYPE YOUR PASSPHRASE`;
    $("enrollFeedback").textContent = "Start typing at your natural pace.";
    $("enrollGap").textContent = "GAP: —";
    $("enrollNext").disabled = true;
    if (removeEnrollListeners) removeEnrollListeners();
    removeEnrollListeners = bindStrictInput(enrollInput, state.capture, () => {
      $("enrollCharCount").textContent = `${state.capture.chars.length} / ${phrase.length} chars`;
      const gaps = getIntervals(state.capture.times);
      $("enrollGap").textContent = gaps.length ? `GAP: ${gaps[gaps.length - 1].toFixed(0)} MS` : "GAP: —";
      $("enrollFeedback").textContent = "Capturing keystroke timing…";
    }, finishEnrollmentRound);
  });

  function finishEnrollmentRound() {
    const typed = state.capture.chars.join("");
    if (typed !== state.phrase) {
      $("enrollFeedback").textContent = "Passphrase mismatch. Use Backspace and correct it, then finish typing.";
      // Keep input editable; exact-length wrong attempts can be corrected by Backspace.
      return;
    }
    const intervals = getIntervals(state.capture.times);
    if (!intervals.length || intervals.some(n => !Number.isFinite(n) || n <= 0)) {
      $("enrollFeedback").textContent = "Not enough valid timing data. Reset this round and try again.";
      return;
    }
    if (!state.enrollProfiles) state.enrollProfiles = [];
    state.enrollProfiles.push(intervals);
    state.round++;
    enrollInput.disabled = true;
    if (removeEnrollListeners) { removeEnrollListeners(); removeEnrollListeners = null; }
    $("enrollFeedback").textContent = `Round ${state.round} captured successfully.`;
    $("enrollPrompt").textContent = state.round === 3 ? "PROFILE CREATED" : "ROUND CAPTURED";
    updateDashboard();
    if (state.round === 3) {
      state.profile = { phrase: state.phrase, intervals: averageProfiles(state.enrollProfiles), createdAt: new Date().toISOString(), version: 1 };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.profile));
      verifyInput.disabled = false;
      $("clearVerify").disabled = false;
      $("profileStatus").textContent = "ENROLLED";
      $("profileHint").textContent = "Your rhythm profile is saved locally";
      $("resultTitle").textContent = "PROFILE ENROLLED";
      $("resultText").textContent = "Your typing cadence is ready for verification.";
      $("verifyState").textContent = "READY";
      $("verifyState").style.color = "var(--green)";
    } else {
      $("enrollNext").disabled = false;
    }
  }

  $("resetProfile").addEventListener("click", () => {
    if (removeEnrollListeners) removeEnrollListeners();
    state.round = 0; state.phrase = ""; state.enrollProfiles = []; state.profile = null; state.capture = null;
    localStorage.removeItem(STORAGE_KEY);
    enrollInput.value = ""; enrollInput.disabled = true; enrollPhrase.value = "";
    verifyInput.value = ""; verifyInput.disabled = true; $("clearVerify").disabled = true;
    $("profileStatus").textContent = "NOT ENROLLED"; $("profileHint").textContent = "Complete enrollment to begin";
    $("enrollPrompt").textContent = "READY TO CAPTURE"; $("enrollFeedback").textContent = "Enter a passphrase above to start.";
    $("enrollCharCount").textContent = "0 chars"; $("enrollGap").textContent = "GAP: —";
    $("verifyState").textContent = "LOCKED"; $("verifyState").style.color = "var(--red)";
    $("resultBox").className = "result-box neutral"; $("resultTitle").textContent = "SYSTEM LOCKED";
    $("resultText").textContent = "Complete enrollment to enable authentication."; $("scoreValue").textContent = "—%";
    $("cadenceChart").className = "chart-empty"; $("cadenceChart").textContent = "Your cadence comparison will appear here after a verification attempt.";
    $("chartSummary").textContent = "0 INTERVALS CAPTURED"; $("lastMetric").innerHTML = "—<em>%</em>";
    updateDashboard();
  });

  function scoreAttempt(expected, actual) {
    if (expected.length !== actual.length || !expected.length) return { score: 0, scores: [] };
    const expectedMean = expected.reduce((a,b) => a+b, 0) / expected.length;
    const actualMean = actual.reduce((a,b) => a+b, 0) / actual.length;
    const normalized = state.mode === "normalized";
    const scores = expected.map((e, i) => {
      const a = actual[i];
      const ref = normalized ? e / expectedMean : e;
      const val = normalized ? a / actualMean : a;
      const difference = Math.abs(ref - val) / Math.max(Math.abs(ref), 1);
      return Math.max(0, 100 * (1 - difference));
    });
    return { score: scores.reduce((a,b) => a+b, 0) / scores.length, scores };
  }

  verifyInput.addEventListener("focus", () => {
    if (!state.profile || state.capture) return;
    beginVerification();
  });

  function beginVerification() {
    if (!state.profile) return;
    if (removeVerifyListeners) removeVerifyListeners();
    state.verifyCapture = startCapture(verifyInput, "verify");
    state.verifyCapture.expectedLength = state.profile.phrase.length;
    $("verifyState").textContent = "TYPING";
    $("verifyState").style.color = "var(--cyan)";
    removeVerifyListeners = bindStrictInput(verifyInput, state.verifyCapture, () => {
      const count = state.verifyCapture.chars.length;
      $("verifyState").textContent = `${count}/${state.profile.phrase.length}`;
      $("resultText").textContent = "Keystrokes captured. Complete the passphrase to evaluate rhythm.";
    }, finishVerification);
  }

  function finishVerification() {
    const typed = state.verifyCapture.chars.join("");
    const actual = getIntervals(state.verifyCapture.times);
    if (typed !== state.profile.phrase) {
      showResult(false, 0, "PASSPHRASE INCORRECT", "The passphrase does not match your enrolled profile.", actual);
      return;
    }
    const result = scoreAttempt(state.profile.intervals, actual);
    const tolerance = Number($("tolerance").value);
    const accepted = result.score >= 100 - tolerance;
    showResult(accepted, result.score, accepted ? "ACCESS GRANTED" : "ACCESS DENIED", accepted ? "Passphrase and typing rhythm verified." : "Passphrase is correct, but the typing rhythm differs too much.", actual);
  }

  function showResult(accepted, score, title, message, actual) {
    $("resultBox").className = `result-box ${accepted ? "success" : "denied"}`;
    $("resultTitle").textContent = title;
    $("resultText").textContent = message;
    $("scoreValue").textContent = `${Math.round(score)}%`;
    $("verifyState").textContent = accepted ? "UNLOCKED" : "DENIED";
    $("verifyState").style.color = accepted ? "var(--green)" : "var(--red)";
    $("lastMetric").innerHTML = `${Math.round(score)}<em>%</em>`;
    renderChart(state.profile.intervals, actual);
    const record = { time: new Date().toLocaleString(), score: Math.round(score), accepted, mode: state.mode };
    state.history.unshift(record); state.history = state.history.slice(0,5);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
    renderHistory();
    if (removeVerifyListeners) { removeVerifyListeners(); removeVerifyListeners = null; }
    state.verifyCapture = null;
    verifyInput.disabled = true;
    $("clearVerify").disabled = false;
  }

  $("clearVerify").addEventListener("click", () => {
    if (removeVerifyListeners) { removeVerifyListeners(); removeVerifyListeners = null; }
    verifyInput.disabled = false; verifyInput.value = ""; state.verifyCapture = null;
    $("verifyState").textContent = "READY"; $("verifyState").style.color = "var(--green)";
    $("resultBox").className = "result-box neutral"; $("resultTitle").textContent = "READY TO VERIFY";
    $("resultText").textContent = "Type your passphrase to check your rhythm."; $("scoreValue").textContent = "—%";
    beginVerification();
  });

  function renderChart(expected, actual) {
    if (!actual.length) {
      $("cadenceChart").className = "chart-empty";
      $("cadenceChart").textContent = "No intervals available for this attempt.";
      $("chartSummary").textContent = "0 INTERVALS CAPTURED";
      return;
    }
    const max = Math.max(...expected, ...actual, 1);
    $("cadenceChart").className = "bar-chart";
    $("cadenceChart").innerHTML = actual.map((value, i) => {
      const exp = expected[i] || 0;
      const actualHeight = Math.max(3, value / max * 100);
      const expectedHeight = Math.max(3, exp / max * 100);
      return `<div class="bar-group" title="Gap ${i+1}: expected ${exp.toFixed(0)}ms, actual ${value.toFixed(0)}ms"><div class="bar expected" style="height:${expectedHeight}%"></div><div class="bar actual" style="height:${actualHeight}%"></div><span class="bar-label">${i+1}</span></div>`;
    }).join("");
    $("chartSummary").textContent = `${actual.length} INTERVALS CAPTURED`;
  }

  function renderHistory() {
    $("historyCount").textContent = `${state.history.length} / 5`;
    if (!state.history.length) {
      $("historyList").className = "history-empty";
      $("historyList").textContent = "No authentication attempts recorded yet.";
      return;
    }
    $("historyList").className = "";
    $("historyList").innerHTML = state.history.map(item => `<div class="history-item"><div>${escapeHtml(item.time)}<small>${escapeHtml(item.mode.toUpperCase())} MODE</small></div><span class="history-score">${item.score}%</span><span class="history-status ${item.accepted ? "" : "denied"}">${item.accepted ? "GRANTED" : "DENIED"}</span></div>`).join("");
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
  }

  $("tolerance").addEventListener("input", event => $("toleranceValue").textContent = `${event.target.value}%`);
  document.querySelectorAll(".mode").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".mode").forEach(b => b.classList.remove("active"));
    button.classList.add("active"); state.mode = button.dataset.mode;
  }));

  // Begin the first verification attempt on click/tap as well as keyboard focus.
  verifyInput.addEventListener("click", () => { if (!state.verifyCapture && state.profile && !verifyInput.disabled) beginVerification(); });

  loadSavedData();
})();