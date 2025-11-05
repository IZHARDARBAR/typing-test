import React, { useEffect, useMemo, useRef, useState } from "react"

// ----------------------- Utility Helpers -----------------------
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)]
const formatDate = (d = new Date()) => d.toLocaleString()

// ----------------------- Audio Helper -----------------------
function playTone(frequency, duration) {
  if (typeof window === "undefined") return; // Skip in non-browser environments
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = ctx.createOscillator();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
  oscillator.connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + duration);
}

// ----------------------- Sample texts -----------------------
const TEXTS = {
  easy: [
    "time code learn build share",
    "fast hands focus calm rhythm",
    "type small words again and again",
    "keep your eyes on the text",
    "practice daily to improve speed",
  ],
  medium: [
    "Typing fast requires patience and consistency over time.",
    "Frontend developers enjoy crafting clean and accessible UIs.",
    "Accuracy matters more than speed at the beginning of practice.",
    "Short sessions every day are better than long ones once a week.",
    "Muscle memory grows when you keep a steady pace and posture.",
  ],
  hard: [
    "Beneath the habit of rapid typing lies quiet discipline: deliberate practice, careful posture, and gently increasing difficulty.",
    "Clean code mirrors clear thinking; precision in your keystrokes eventually becomes precision in your ideas.",
    "Consistency beats intensity. Ten mindful minutes daily will outrun sporadic bursts of chaotic effort.",
  ],
}

// Achievements thresholds
const ACHIEVEMENTS = [
  { id: "50wpm", label: "🔥 50 WPM Club", predicate: (s) => s.wpm >= 50 },
  { id: "100wpm", label: "🚀 100 WPM Club", predicate: (s) => s.wpm >= 100 },
  { id: "perfect", label: "🎯 100% Accuracy", predicate: (s) => s.accuracy === 100 },
  { id: "marathon", label: "🏅 Marathon (120s)", predicate: (s) => s.duration >= 120 },
]

// ----------------------- Main App -----------------------
export default function App() {
  // Theme
  const [darkMode, setDarkMode] = useState(true)
  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode)
  }, [darkMode])

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-950 text-gray-900 dark:text-white transition-colors antialiased">
      <div className="max-w-5xl mx-auto px-4 py-8">
        <Header darkMode={darkMode} setDarkMode={setDarkMode} />
        <TypingApp />
      </div>
    </div>
  )
}

// ----------------------- Header -----------------------
function Header({ darkMode, setDarkMode }) {
  return (
    <header className="flex items-center justify-between mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold">⚡ Typing Speed Lab</h1>
        <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">Polished typing test with analytics, achievements & more</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={() => setDarkMode(!darkMode)}
          className="px-3 py-2 rounded-md bg-gray-200 dark:bg-gray-800"
        >
          {/* {darkMode ? "☀️ Light" : "🌙 Dark"} */}
        </button>
        <a
          className="text-sm px-3 py-2 rounded-md bg-gray-200 dark:bg-gray-800"
          href="#stats"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById("stats")?.scrollIntoView({ behavior: "smooth" })
          }}
        >
          View stats
        </a>
      </div>
    </header>
  )
}

// ----------------------- TypingApp (big) -----------------------
function TypingApp() {
  // core states
  const [difficulty, setDifficulty] = useState("medium")
  const [customMode, setCustomMode] = useState(false)
  const [customText, setCustomText] = useState("")

  const [duration, setDuration] = useState(60)
  const [timeLeft, setTimeLeft] = useState(60)
  const [isActive, setIsActive] = useState(false)

  const [text, setText] = useState("")
  const [userInput, setUserInput] = useState("")
  const [mistakes, setMistakes] = useState(0)

  // live graph data sample every second
  const [liveData, setLiveData] = useState([]) // { t: secondsRemaining, wpm }

  // results
  const [wpm, setWpm] = useState(0)
  const [accuracy, setAccuracy] = useState(100)

  // storage
  const [leaderboard, setLeaderboard] = useState([])
  const [history, setHistory] = useState([])
  const [unlocked, setUnlocked] = useState([]) // achievements ids

  // refs
  const inputRef = useRef(null)
  const startedAtRef = useRef(null)
  const timerRef = useRef(null)

  // Load storage
  useEffect(() => {
    setLeaderboard(JSON.parse(localStorage.getItem("tt_leaderboard")) || [])
    setHistory(JSON.parse(localStorage.getItem("tt_history")) || [])
    setUnlocked(JSON.parse(localStorage.getItem("tt_achievements")) || [])
  }, [])

  // init text
  useEffect(() => {
    setTextSource()
  }, [])

  // Timer effect
  useEffect(() => {
    if (!isActive) return
    if (timeLeft <= 0) return

    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(timerRef.current)
          finishTest()
          return 0
        }
        return t - 1
      })
    }, 1000)

    const liveSampler = setInterval(() => {
      sampleLiveWpm()
    }, 1000)

    return () => {
      clearInterval(timerRef.current)
      clearInterval(liveSampler)
    }
  }, [isActive, timeLeft])

  // derived
  const progress = useMemo(() => clamp((timeLeft / duration) * 100, 0, 100), [timeLeft, duration])

  // ----------------------- Helpers -----------------------
  function setTextSource(nextDifficulty = difficulty, nextCustom = customMode) {
    if (nextCustom) {
      const cleaned = (customText || "").trim().replace(/\s+/g, " ")
      setText(cleaned.length > 0 ? cleaned : "Please add your custom text here.")
    } else {
      setText(pickRandom(TEXTS[nextDifficulty]))
    }
  }

  function resetAll(regenText = true) {
    clearInterval(timerRef.current)
    setIsActive(false)
    setUserInput("")
    setTimeLeft(duration)
    setWpm(0)
    setAccuracy(100)
    setMistakes(0)
    setLiveData([])
    startedAtRef.current = null
    if (regenText) setTextSource()
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  function changeDuration(t) {
    setDuration(t)
    setTimeLeft(t)
    resetAll(false)
  }

  function changeDifficulty(d) {
    setDifficulty(d)
    if (!customMode) setTextSource(d, false)
    resetAll(false)
  }

  function toggleCustom() {
    const next = !customMode
    setCustomMode(next)
    if (next) setTextSource(difficulty, true)
    else setTextSource(difficulty, false)
    resetAll(false)
  }

  // ----------------------- Input handling -----------------------
  function handleInput(e) {
    const val = e.target.value
    // start
    if (!isActive && timeLeft > 0) {
      setIsActive(true)
      startedAtRef.current = Date.now()
      // initial sample point
      setLiveData((d) => [...d, { t: duration, wpm: 0 }])
    }

    setUserInput(val)

    // mistakes (char-level)
    let wrong = 0
    for (let i = 0; i < val.length; i++) {
      if (val[i] !== (text[i] || "")) wrong++
    }
    setMistakes(wrong)

    // word-by-word mistake feedback + sound/vibrate when a word completed
    const lastChar = val[val.length - 1]
    if (lastChar === " " || val.length >= text.length) {
      // check last word correctness
      const typedWords = val.trim().split(/\s+/)
      const targetWords = text.trim().split(/\s+/)
      const idx = typedWords.length - 1
      const isCorrect = typedWords[idx] === targetWords[idx]
      if (!isCorrect) {
        playTone(220, 0.06) // mistake tone
        if (navigator.vibrate) navigator.vibrate(50)
      } else {
        playTone(880, 0.04) // good tone
      }
    }

    // auto finish when typed entire text
    if (val.length >= text.length) {
      finishTest()
    }
  }

  // ----------------------- Live WPM sampling -----------------------
  function sampleLiveWpm() {
    const elapsedMs = startedAtRef.current ? Math.max(1, Date.now() - startedAtRef.current) : (duration - timeLeft) * 1000
    const minutes = elapsedMs / 1000 / 60
    // correct chars so far
    let correct = 0
    for (let i = 0; i < userInput.length; i++) {
      if (userInput[i] === text[i]) correct++
    }
    const currentWpm = Math.round((correct / 5) / Math.max(minutes, 1 / 60))
    setLiveData((d) => [...d, { t: timeLeft, wpm: currentWpm }].slice(-duration - 5))
  }

  // ----------------------- Finish -----------------------
  function finishTest() {
    setIsActive(false)
    clearInterval(timerRef.current)

    const elapsedMs = startedAtRef.current ? Math.max(1, Date.now() - startedAtRef.current) : (duration - timeLeft) * 1000
    const minutes = elapsedMs / 1000 / 60

    // compute correct chars
    let correct = 0
    for (let i = 0; i < userInput.length; i++) {
      if (userInput[i] === text[i]) correct++
    }
    const typed = userInput.length
    const wrong = typed - correct
    const computedWpm = Math.round((correct / 5) / Math.max(minutes, 1 / 60))
    const acc = typed > 0 ? Math.round((correct / typed) * 100) : 100

    setWpm(isNaN(computedWpm) ? 0 : computedWpm)
    setAccuracy(isNaN(acc) ? 0 : acc)
    setMistakes(wrong)

    // achievements
    const newEntry = {
      wpm: isNaN(computedWpm) ? 0 : computedWpm,
      accuracy: isNaN(acc) ? 0 : acc,
      mistakes: wrong,
      duration,
      mode: customMode ? "custom" : difficulty,
      date: formatDate(),
    }

    // update history
    const newHistory = [newEntry, ...history].slice(0, 50)
    setHistory(newHistory)
    localStorage.setItem("tt_history", JSON.stringify(newHistory))

    // leaderboard top by wpm
    const newLb = [...leaderboard, newEntry].sort((a, b) => b.wpm - a.wpm).slice(0, 10)
    setLeaderboard(newLb)
    localStorage.setItem("tt_leaderboard", JSON.stringify(newLb))

    // unlock achievements
    const found = [...unlocked]
    ACHIEVEMENTS.forEach((ach) => {
      if (!found.includes(ach.id) && ach.predicate(newEntry)) found.push(ach.id)
    })
    if (found.length !== unlocked.length) {
      setUnlocked(found)
      localStorage.setItem("tt_achievements", JSON.stringify(found))
    }
  }

  // ----------------------- Export CSV -----------------------
  function exportCSV() {
    const rows = [["date", "wpm", "accuracy", "mistakes", "duration", "mode"], ...history.map((h) => [h.date, h.wpm, h.accuracy, h.mistakes, h.duration, h.mode])]
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `typing_history_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function clearHistory() {
    if (!confirm("Clear history? This cannot be undone.")) return
    setHistory([])
    localStorage.removeItem("tt_history")
  }

  function clearLeaderboard() {
    if (!confirm("Clear leaderboard?")) return
    setLeaderboard([])
    localStorage.removeItem("tt_leaderboard")
  }

  // ----------------------- Word/Char render -----------------------
  function renderText() {
    const words = text.split(/(\s+)/) // keep spaces
    const typed = userInput
    // We'll compare word-by-word where possible
    const typedWords = typed.trim().length ? typed.trim().split(/\s+/) : []
    const targetWords = text.trim().length ? text.trim().split(/\s+/) : []

    // Build output spans
    let wordIndex = 0
    let charCount = 0

    return words.map((seg, idx) => {
      const isSpace = /^\s+$/.test(seg)
      if (isSpace) {
        charCount += seg.length
        return (
          <span key={idx} className="text-gray-400">
            {seg}
          </span>
        )
      }

      // Compare this word
      const typedWord = typedWords[wordIndex] || ""
      const correctWord = targetWords[wordIndex] || ""
      const fullyTyped = typedWord.length >= correctWord.length
      const isCorrect = typedWord === correctWord && typedWord.length > 0

      // Determine class by char-level too for partial words
      const chars = seg.split("")
      const spans = chars.map((ch, ci) => {
        const globalIdx = charCount + ci
        const typedChar = userInput[globalIdx]
        let cls = "text-gray-500"
        if (typedChar !== undefined) cls = typedChar === ch ? "text-green-500" : "text-red-500"
        return (
          <span key={ci} className={cls}>
            {ch}
          </span>
        )
      })

      // overlay border for fully typed word correctness
      const containerCls = isCorrect ? "bg-emerald-100/20 rounded px-0.5" : fullyTyped && !isCorrect ? "bg-red-100/20 rounded px-0.5" : ""

      wordIndex++
      charCount += seg.length
      return (
        <span key={idx} className={`mr-0.5 ${containerCls}`}>
          {spans}
        </span>
      )
    })
  }

  // ----------------------- Small Chart (SVG) -----------------------
  function WpmChart({ data }) {
    if (!data || data.length === 0) return <div className="text-xs text-gray-500">No live data</div>
    // normalize to fixed width
    const width = 300
    const height = 80
    const maxWpm = Math.max(30, ...data.map((d) => d.wpm))
    const points = data.map((d, i) => {
      const x = (i / (data.length - 1 || 1)) * width
      const y = height - (d.wpm / maxWpm) * height
      return `${x},${y}`
    }).join(" ")

    return (
      <svg width={width} height={height} className="block">
        <polyline fill="none" stroke="#60A5FA" strokeWidth={2} points={points} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    )
  }

  // ----------------------- UI -----------------------
  return (
    <div className="rounded-2xl shadow-lg overflow-hidden border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
      {/* progress */}
      <div className="h-2 w-full bg-gray-200 dark:bg-gray-800">
        <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
      </div>

      <div className="p-6 space-y-4">
        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">⏱</span>
            {[30, 60, 120].map((t) => (
              <button key={t} onClick={() => changeDuration(t)} className={`px-3 py-1 rounded ${duration === t ? "bg-blue-600 text-white" : "bg-gray-200 dark:bg-gray-800"}`}>
                {t}s
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">🎯</span>
            {[
              { id: "easy", label: "Easy" },
              { id: "medium", label: "Medium" },
              { id: "hard", label: "Hard" },
            ].map((d) => (
              <button key={d.id} onClick={() => changeDifficulty(d.id)} disabled={customMode} className={`px-3 py-1 rounded ${difficulty === d.id && !customMode ? "bg-blue-600 text-white" : "bg-gray-200 dark:bg-gray-800"}`}>
                {d.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm">✍️ Custom</label>
            <button onClick={toggleCustom} className={`px-3 py-1 rounded ${customMode ? "bg-blue-600 text-white" : "bg-gray-200 dark:bg-gray-800"}`}>
              {customMode ? "On" : "Off"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => resetAll(true)} className="px-3 py-1 rounded bg-blue-600 text-white">Restart</button>
            <button onClick={exportCSV} className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-800">Export CSV</button>
          </div>
        </div>

        {/* custom text */}
        {customMode && (
          <div>
            <label className="text-sm text-gray-600 dark:text-gray-400">Paste custom text</label>
            <textarea value={customText} onChange={(e) => { setCustomText(e.target.value); setTextSource(difficulty, true); resetAll(false) }} rows={3} className="w-full mt-2 p-3 rounded bg-gray-50 dark:bg-gray-950 border border-gray-300 dark:border-gray-700" placeholder="Your custom practice text..." />
          </div>
        )}

        {/* typing area */}
        <div className="p-4 rounded bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-lg leading-relaxed select-none">
          {renderText()}
        </div>

        <textarea ref={inputRef} value={userInput} onChange={handleInput} disabled={timeLeft === 0 && !isActive} placeholder="Start typing here..." className="w-full h-28 p-4 rounded bg-white dark:bg-gray-950 border border-gray-300 dark:border-gray-700 focus:outline-none" />

        {/* live row */}
        <div className="flex items-center justify-between gap-4 text-sm">
          <div>❌ Mistakes: <span className="font-bold">{mistakes}</span></div>
          <div>⏳ Time Left: <span className="font-bold">{timeLeft}s</span></div>
          <div className="flex items-center gap-3">
            <div className="text-xs text-gray-500">Live WPM</div>
            <WpmChart data={liveData.slice(-10)} />
          </div>
        </div>

        {/* results */}
        {(!isActive && (timeLeft === 0 || userInput.length >= text.length)) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded bg-gray-100 dark:bg-gray-800 text-center">
              <div className="text-2xl font-bold">{wpm}</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">WPM</div>
            </div>
            <div className="p-3 rounded bg-gray-100 dark:bg-gray-800 text-center">
              <div className="text-2xl font-bold">{accuracy}%</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">Accuracy</div>
            </div>
            <div className="p-3 rounded bg-gray-100 dark:bg-gray-800 text-center">
              <div className="text-2xl font-bold">{mistakes}</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">Mistakes</div>
            </div>
          </div>
        )}

        {/* leaderboard & achievements */}
        <div className="pt-4 border-t border-gray-200 dark:border-gray-800">
          <div className="flex items-start justify-between gap-4">
            <div className="w-full lg:w-2/3">
              <h3 className="font-semibold mb-2">🏆 Leaderboard (Top 10)</h3>
              {leaderboard.length === 0 ? <div className="text-sm text-gray-500">No scores yet</div> : (
                <ul className="space-y-2">
                  {leaderboard.map((e, i) => (
                    <li key={i} className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 p-2 rounded">
                      <div className="flex items-center gap-3">
                        <div className="text-sm font-medium">{i + 1}. {e.wpm} WPM</div>
                        <div className="text-xs text-gray-500">{e.accuracy}%</div>
                        <div className="text-xs text-gray-400">{e.mistakes} mistakes</div>
                      </div>
                      <div className="text-xs text-gray-500">{e.date}</div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2 mt-3">
                <button onClick={() => { navigator.clipboard?.writeText(JSON.stringify(leaderboard)); alert('Leaderboard copied') }} className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-800">Copy JSON</button>
                <button onClick={() => clearLeaderboard()} className="px-3 py-1 rounded bg-red-600 text-white">Clear</button>
              </div>
            </div>

            <div className="w-full lg:w-1/3">
              <h3 className="font-semibold mb-2">🏅 Achievements</h3>
              <div className="space-y-2">
                {ACHIEVEMENTS.map((a) => (
                  <div key={a.id} className={`p-2 rounded ${unlocked.includes(a.id) ? 'bg-amber-100 dark:bg-amber-900/30' : 'bg-gray-50 dark:bg-gray-800'}`}>
                    <div className="text-sm font-medium">{a.label}</div>
                    <div className="text-xs text-gray-500">{unlocked.includes(a.id) ? 'Unlocked' : 'Locked'}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* history */}
          <div id="stats" className="mt-4">
            <h3 className="font-semibold mb-2">📊 History</h3>
            <div className="flex items-center gap-2 mb-2">
              <button onClick={exportCSV} className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-800">Export CSV</button>
              <button onClick={() => clearHistory()} className="px-3 py-1 rounded bg-red-600 text-white">Clear History</button>
            </div>
            {history.length === 0 ? <div className="text-sm text-gray-500">No history</div> : (
              <div className="grid gap-2">
                {history.map((h, i) => (
                  <div key={i} className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 p-2 rounded text-sm">
                    <div>{h.date} • {h.mode}/{h.duration}s</div>
                    <div className="font-medium">{h.wpm} WPM • {h.accuracy}%</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div>
          <p className="text-center">© 2025 Izhar DarBar. All rights reserved.</p>
        </div>
      </div>
    </div>
  )
}