import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const API = import.meta.env.VITE_API_URL || ''
const INITIAL_BALL_WINDOW = 80
const savedUser = () => {
  try { return JSON.parse(localStorage.getItem('krikbuzz-user') || 'null') } catch { return null }
}

async function api(path, { token, ...options } = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    cache: 'no-store',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`)
  return data
}

function App() {
  const [match, setMatch] = useState(null)
  const [balls, setBalls] = useState([])
  const [leaderboard, setLeaderboard] = useState([])
  const [inningsSummary, setInningsSummary] = useState(null)
  const [messages, setMessages] = useState([])
  const [user, setUser] = useState(savedUser)
  const [token, setToken] = useState(() => localStorage.getItem('krikbuzz-token'))
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [tab, setTab] = useState('chat')
  const [connection, setConnection] = useState('connecting')
  const [online, setOnline] = useState(navigator.onLine)
  const [installPrompt, setInstallPrompt] = useState(null)
  const [pwaHelpOpen, setPwaHelpOpen] = useState(false)
  const [lastSeq, setLastSeq] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' })
  const [chatText, setChatText] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [prediction, setPrediction] = useState('6-10')
  const [predictionBusy, setPredictionBusy] = useState(false)
  const [leaderboardLoading, setLeaderboardLoading] = useState(false)
  const sequence = useRef(0)
  const matchSequence = useRef(0)
  const leaderboardRequest = useRef(0)
  const chatEnd = useRef(null)

  useEffect(() => {
    matchSequence.current = match?.seq ?? 0
  }, [match?.seq])

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine)
    const captureInstall = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    window.addEventListener('beforeinstallprompt', captureInstall)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
      window.removeEventListener('beforeinstallprompt', captureInstall)
    }
  }, [])

  async function installApp() {
    if (installPrompt) {
      await installPrompt.prompt()
      setInstallPrompt(null)
      setPwaHelpOpen(false)
      return
    }
    setPwaHelpOpen((open) => !open)
  }

  const loadMatches = useCallback(async () => {
    try {
      setError('')
      const data = await api('/api/matches')
      const selected = data.matches.find((item) => item.id === 'demo') || data.matches[0]
      setMatch(selected || null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadLeaderboard = useCallback(async (matchId) => {
    if (!matchId) return
    const requestId = ++leaderboardRequest.current
    setLeaderboardLoading(true)
    try {
      const data = await api(`/api/matches/${matchId}/leaderboard`)
      if (requestId === leaderboardRequest.current) setLeaderboard(data.leaderboard)
    } catch (err) {
      if (requestId === leaderboardRequest.current) setNotice(err.message)
    } finally {
      if (requestId === leaderboardRequest.current) setLeaderboardLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!match?.id) return undefined
    // WebSocket events provide immediate updates; polling recovers if a client
    // misses an event while reconnecting or the socket drops briefly.
    const refreshId = window.setInterval(() => loadLeaderboard(match.id), 2000)
    return () => window.clearInterval(refreshId)
  }, [loadLeaderboard, match?.id])

  useEffect(() => {
    let active = true
    api('/api/matches').then((data) => {
      if (active) setMatch(data.matches.find((item) => item.id === 'demo') || data.matches[0] || null)
    }).catch((err) => {
      if (active) setError(err.message)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const applyEvent = useCallback((event) => {
    if (event.type === 'ball') {
      sequence.current = Math.max(sequence.current, event.seq)
      setLastSeq(sequence.current)
      setBalls((current) => current.some((ball) => ball.seq === event.seq)
        ? current.map((ball) => ball.seq === event.seq ? { ...ball, ...event } : ball)
        : [...current, event].slice(-80))
      loadMatches()
    } else if (event.type === 'commentary') {
      setBalls((current) => current.map((ball) => ball.seq === event.seq ? { ...ball, commentary: event.text } : ball))
    } else if (event.type === 'chat' && event.message) {
      if (event.message.cycle !== undefined && event.message.cycle !== match?.cycle) return
      setMessages((current) => current.some((message) => message.id === event.message.id)
        ? current : [...current, event.message].slice(-80))
    } else if (event.type === 'leaderboard') {
      loadLeaderboard(match?.id)
    } else if (event.type === 'inningsSummary') {
      if (event.summary.cycle === match?.cycle) setInningsSummary(event.summary)
    }
  }, [loadLeaderboard, loadMatches, match?.cycle, match?.id])

  useEffect(() => {
    if (!match?.id) return undefined
    let active = true
    let socket
    let retry = 500
    let retryTimer
    const loadData = async () => {
      try {
        const [ballData, chatData, summaryData] = await Promise.all([
          api(`/api/matches/${match.id}/balls?since=${Math.max(0, matchSequence.current - INITIAL_BALL_WINDOW)}`),
          api(`/api/matches/${match.id}/chat`),
          api(`/api/matches/${match.id}/summaries`),
        ])
        if (!active) return
        setBalls(ballData.balls)
        sequence.current = ballData.balls.reduce((max, ball) => Math.max(max, ball.seq), 0)
        setLastSeq(sequence.current)
        loadLeaderboard(match.id)
        setMessages(chatData.messages)
        setInningsSummary(summaryData.summaries.find((summary) => summary.cycle === match.cycle) || null)
      } catch (err) {
        if (active && navigator.onLine) setError(err.message)
      }
    }
    const connect = () => {
      if (!active) return
      const base = API ? new URL(API, window.location.href) : window.location
      const wsScheme = base.protocol === 'https:' ? 'wss:' : 'ws:'
      const url = `${wsScheme}//${base.host}/ws?matchId=${encodeURIComponent(match.id)}&since=${sequence.current}`
      socket = new WebSocket(url)
      socket.onopen = () => {
        retry = 500
        setConnection('live')
        loadLeaderboard(match.id)
      }
      socket.onmessage = (event) => {
        try { applyEvent(JSON.parse(event.data)) } catch { /* Ignore malformed socket messages. */ }
      }
      socket.onclose = () => {
        if (!active) return
        setConnection('reconnecting')
        retryTimer = window.setTimeout(connect, retry)
        retry = Math.min(retry * 2, 8000)
      }
      socket.onerror = () => socket.close()
    }
    loadData().then(connect)
    return () => {
      active = false
      clearTimeout(retryTimer)
      socket?.close()
    }
  }, [match?.id, match?.cycle, applyEvent, loadLeaderboard])

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [messages])

  const overLabel = useMemo(() => `${match?.score?.overs ?? '0.0'} overs`, [match])
  const visibleBalls = useMemo(() => balls.filter((ball) => ball.cycle === match?.cycle), [balls, match?.cycle])
  const latestBall = visibleBalls.at(-1)

  async function submitAuth(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    try {
      const route = authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login'
      const data = await api(route, { method: 'POST', body: JSON.stringify(authForm) })
      setToken(data.token)
      setUser(data.user)
      localStorage.setItem('krikbuzz-token', data.token)
      localStorage.setItem('krikbuzz-user', JSON.stringify(data.user))
      setAuthOpen(false)
      setAuthForm({ name: '', email: '', password: '' })
    } catch (err) {
      setNotice(err.message)
    } finally {
      setBusy(false)
    }
  }

  function logout() {
    localStorage.removeItem('krikbuzz-token')
    localStorage.removeItem('krikbuzz-user')
    setToken(null)
    setUser(null)
  }

  async function sendChat(event) {
    event.preventDefault()
    if (!token || !chatText.trim()) return
    setBusy(true)
    setNotice('')
    try {
      const data = await api(`/api/matches/${match.id}/chat`, {
        method: 'POST', token, body: JSON.stringify({ text: chatText }),
      })
      setMessages((current) => current.some((message) => message.id === data.message.id)
        ? current : [...current, data.message])
      setChatText('')
    } catch (err) { setNotice(err.message) } finally { setBusy(false) }
  }

  async function askMatch(event) {
    event.preventDefault()
    if (!question.trim()) return
    setBusy(true)
    setAnswer('')
    try {
      const data = await api(`/api/matches/${match.id}/ask`, {
        method: 'POST', body: JSON.stringify({ question }),
      })
      setAnswer(data.answer)
    } catch (err) { setAnswer(err.message) } finally { setBusy(false) }
  }

  async function submitPrediction(event) {
    event.preventDefault()
    if (!token) { setAuthOpen(true); return }
    setPredictionBusy(true)
    setNotice('')
    try {
      const over = match?.predictionOver
      if (!over) throw new Error('Predictions are closed for this innings.')
      await api(`/api/matches/${match.id}/predictions`, {
        method: 'POST', token, body: JSON.stringify({ innings: match.innings || 1, over, bucket: prediction }),
      })
      setNotice(`Prediction locked for over ${over}.`)
      const board = await api(`/api/matches/${match.id}/leaderboard`)
      setLeaderboard(board.leaderboard)
    } catch (err) { setNotice(err.message) } finally { setPredictionBusy(false) }
  }

  if (loading) return <main className="app-shell"><div className="loading-card">Loading the live centre…</div></main>

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Krikbuzz Live home"><span className="brand-mark">K</span><span>KRIKBUZZ<span className="brand-light"> LIVE</span></span></a>
        <div className="top-actions">
          <span className={`connection ${connection}`}><i />{connection === 'live' ? 'LIVE' : 'RECONNECTING'}</span>
          {!online && <span className="offline-indicator" role="status" title="Showing the last saved match scorecard">OFFLINE</span>}
          <button className="install-app" onClick={installApp}>{installPrompt ? 'Install app' : 'PWA / offline'}</button>
          {user ? <button className="user-chip" onClick={logout} title="Log out">{user.name || user.email}<span>↗</span></button>
            : <button className="sign-in" onClick={() => { setAuthMode('login'); setAuthOpen(true) }}>Sign in <span>↗</span></button>}
        </div>
      </header>

      {pwaHelpOpen && <section className="pwa-help" aria-label="Install and offline scorecard help">
        <div><strong>Krikbuzz works as an offline scorecard.</strong><p>Open the match while online once so your browser can save the app and latest scorecard. Live updates, chat, predictions, and Ask the match need a connection.</p>
          <p><b>Chrome / Edge:</b> use the install icon in the address bar or the browser menu and choose “Install app”. <b>iPhone / iPad:</b> tap Share, then “Add to Home Screen”.</p></div>
        <button onClick={() => setPwaHelpOpen(false)} aria-label="Close PWA help">×</button>
      </section>}

      <div className="content-wrap" id="top">
        <section className="intro-row">
          <div><p className="eyebrow">THE GAME, AS IT HAPPENS</p><h1>Match centre<span className="period">.</span></h1></div>
          <div className="match-switch"><span className="live-dot" /> DEMO MATCH <span className="caret">⌄</span></div>
        </section>

        {error && <div className="notice error" role="alert">{error}<button onClick={loadMatches}>Retry</button></div>}
        {!match && !error && <div className="empty-card">No match is available yet. Start the API service and refresh.</div>}
        {match && <>
          <section className="score-card" aria-label="Live scoreboard">
            <div className="score-topline"><div><span className="live-pill"><i /> LIVE</span><span className="match-format">T20 · INNINGS {match.innings || 1} · DEMO CYCLE {match.cycle || 1}</span></div><span className="match-id">MATCH / {match.id.toUpperCase()}</span></div>
            <div className="teams-row">
              <div className="team-block"><span className="team-badge blue">{match.homeTeam?.slice(0, 2).toUpperCase()}</span><div><strong>{match.homeTeam}</strong><small>{match.battingTeam === match.homeTeam ? 'Batting' : 'Bowled'}</small></div></div>
              <div className="main-score"><strong>{match.score?.runs ?? 0}<span>/</span>{match.score?.wickets ?? 0}</strong><span>{overLabel} <b>·</b> CRR {Number(match.score?.runRate || 0).toFixed(2)}</span></div>
              <div className="team-block away"><span className="team-badge coral">{match.awayTeam?.slice(0, 2).toUpperCase()}</span><div><strong>{match.awayTeam}</strong><small>{match.battingTeam === match.awayTeam ? 'Batting' : match.innings === 1 ? 'Yet to bat' : 'Bowled'}</small></div></div>
            </div>
            <div className="score-footer"><span>Ball-by-ball updates are live</span><span>Sequence <b>#{lastSeq}</b></span></div>
          </section>

          <section className="latest-commentary" aria-label="Latest ball commentary" aria-live="polite" aria-atomic="true">
            <div className="latest-commentary-label"><span className="live-dot" /><span>LIVE COMMENTARY</span>{latestBall && <small>OVER {latestBall.over || 1} · BALL #{latestBall.seq}</small>}</div>
            <div className="latest-commentary-body">
              {latestBall && <strong className={`latest-outcome ${latestBall.wicket ? 'wicket' : ''}`}>{latestBall.outcome || `${latestBall.totalRuns} runs`}</strong>}
              <p>{latestBall?.commentary || 'Commentary for the latest ball is arriving…'}</p>
            </div>
          </section>

          {inningsSummary && <section className="panel innings-summary" aria-label="Latest innings summary" aria-live="polite">
            <div className="panel-heading"><div><p className="eyebrow">INNINGS {inningsSummary.innings} · CYCLE {inningsSummary.cycle}</p><h2>{inningsSummary.team} — {inningsSummary.score.runs}/{inningsSummary.score.wickets}</h2></div><span className="summary-badge">3 highlights</span></div>
            <ul>{inningsSummary.highlights.map((highlight, index) => <li key={`${inningsSummary.cycle}-${inningsSummary.innings}-${index}`}>{highlight}</li>)}</ul>
          </section>}

          <section className="player-scorecards" aria-label="Live player scorecards">
            <section className="panel player-card">
              <div className="panel-heading"><div><p className="eyebrow">{match.battingTeam}</p><h2>Batting</h2></div><span className="subtle">Runs · balls · boundaries</span></div>
              <div className="scorecard-scroll" role="region" aria-label="Batting scorecard" tabIndex="0">
                <table className="player-table">
                  <thead><tr><th scope="col">Batter</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col">Status</th></tr></thead>
                  <tbody>{match.battingCard?.map((player) => <tr key={player.name} className={player.active ? 'active-player' : ''}>
                    <th scope="row">{player.name}</th><td>{player.runs}</td><td>{player.balls}</td><td>{player.fours}</td><td>{player.sixes}</td>
                    <td>{player.dismissed ? 'Out' : player.active ? 'Batting' : player.balls ? 'Not out' : 'Yet to bat'}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </section>
            <section className="panel player-card">
              <div className="panel-heading"><div><p className="eyebrow">{match.innings === 1 ? match.awayTeam : match.homeTeam}</p><h2>Bowling</h2></div><span className="subtle">Overs · runs · wickets</span></div>
              <div className="scorecard-scroll" role="region" aria-label="Bowling scorecard" tabIndex="0">
                <table className="player-table">
                  <thead><tr><th scope="col">Bowler</th><th scope="col">O</th><th scope="col">R</th><th scope="col">W</th><th scope="col">Econ</th></tr></thead>
                  <tbody>{match.bowlingCard?.map((player) => {
                    const overs = Number(player.overs.split('.')[0]) + Number(player.overs.split('.')[1]) / 6
                    const economy = overs ? (player.runs / overs).toFixed(1) : '—'
                    return <tr key={player.name}><th scope="row">{player.name}</th><td>{player.overs}</td><td>{player.runs}</td><td>{player.wickets}</td><td>{economy}</td></tr>
                  })}</tbody>
                </table>
              </div>
            </section>
          </section>

          <section className="main-grid">
            <div className="left-column">
              <section className="panel feed-panel">
                <div className="panel-heading"><div><p className="eyebrow">EVERY BALL COUNTS</p><h2>Ball-by-ball</h2></div><span className="subtle">Newest first</span></div>
                {visibleBalls.length ? <div className="ball-list">{[...visibleBalls].reverse().map((ball) => (
                  <article className="ball-row" key={ball.seq}>
                    <span className={`ball-outcome ${ball.wicket ? 'wicket' : ''}`}>{ball.outcome}</span>
                    <div className="ball-copy"><strong>{ball.wicket ? 'Wicket!' : ball.totalRuns === 4 ? 'Boundary' : ball.totalRuns === 6 ? 'Six!' : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`}</strong><span>{ball.striker ? `${ball.striker} · ` : ''}{ball.extraType ? `${ball.extraType.replace('_', ' ')} · ` : ''}Cycle {ball.cycle || 1}, innings {ball.innings || 1} · over {ball.over || 1}</span>{ball.commentary && <p className="commentary">✦ {ball.commentary}</p>}</div>
                    <small className="ball-seq">#{ball.seq}</small>
                  </article>
                ))}</div> : <div className="empty-state">Waiting for the first ball…</div>}
              </section>

              <section className="panel prediction-panel">
                <div className="panel-heading"><div><p className="eyebrow">CALL THE NEXT OVER</p><h2>Make a prediction</h2></div><span className="lock-tag">🔒 locks at first ball</span></div>
                <p className="panel-description">{match.predictionOver ? `How many runs will be scored in over ${match.predictionOver}?` : 'Predictions are closed for this innings.'}</p>
                <form onSubmit={submitPrediction} className="prediction-form">
                  <div className="bucket-options" role="radiogroup" aria-label="Predicted runs">
                    {['0-5', '6-10', '11+'].map((bucket) => <button type="button" role="radio" aria-checked={prediction === bucket} className={prediction === bucket ? 'bucket selected' : 'bucket'} key={bucket} disabled={!match.predictionOver || predictionBusy} onClick={() => setPrediction(bucket)}>{bucket}<small>runs</small></button>)}
                  </div>
                  <button className="primary-button" disabled={predictionBusy || !match.predictionOver}>{predictionBusy ? 'Saving…' : token ? 'Lock prediction' : 'Sign in to predict'} <span>→</span></button>
                </form>
              </section>
            </div>

            <aside className="right-column">
              <section className="panel leaderboard-panel">
                <div className="panel-heading"><div><p className="eyebrow">WHO CALLED IT?</p><h2>Leaderboard</h2></div><span className="trophy">✦</span></div>
                {leaderboard.length ? <ol className="leaderboard" aria-live="polite">{leaderboard.slice(0, 5).map((entry) => <li key={entry.userId}><span className="rank">{String(entry.rank).padStart(2, '0')}</span><span className="leader-name">{entry.name}</span><strong>{entry.points}<small> pts</small></strong></li>)}</ol> : <div className="empty-state compact">{leaderboardLoading ? 'Loading fan rankings…' : 'No predictions yet. Be the first to call an over.'}</div>}
              </section>

              <section className="panel conversation-panel">
                <div className="panel-heading"><div><p className="eyebrow">FANS + MATCH INTELLIGENCE</p><h2>Match room</h2></div></div>
                <div className="tab-row" role="tablist" aria-label="Match room tools">
                  <button role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>Fan chat</button>
                  <button role="tab" aria-selected={tab === 'ask'} className={tab === 'ask' ? 'active' : ''} onClick={() => setTab('ask')}>Ask the match <span>AI</span></button>
                </div>
                {tab === 'chat' ? <>
                  <div className="chat-list" aria-live="polite">{messages.length ? messages.slice(-25).map((message) => <div className="chat-message" key={message.id}><span className="avatar">{message.name?.slice(0, 1).toUpperCase()}</span><div><strong>{message.name}</strong><p>{message.text}</p></div></div>) : <div className="empty-state compact">The room is quiet. Start the conversation.</div>}<div ref={chatEnd} /></div>
                  {token ? <form className="chat-form" onSubmit={sendChat}><label className="sr-only" htmlFor="chat-message">Write a chat message</label><input id="chat-message" value={chatText} onChange={(event) => setChatText(event.target.value)} maxLength="500" placeholder="Say something…" /><button aria-label="Send chat message" disabled={busy || !chatText.trim()}>↑</button></form> : <button className="signin-prompt" onClick={() => { setAuthMode('login'); setAuthOpen(true) }}>Sign in to join the chat <span>→</span></button>}
                </> : <>
                  <div className="ask-intro"><span className="sparkle">✦</span><p>Answers come from this match’s stored stats. If the data can’t answer, we’ll say so.</p></div>
                  <form className="ask-form" onSubmit={askMatch}><label className="sr-only" htmlFor="match-question">Ask about this match</label><input id="match-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength="300" placeholder="Who is the top scorer?" /><button disabled={busy || !question.trim()} aria-label="Ask the match">→</button></form>
                  {answer && <div className="answer-card" aria-live="polite"><span>✦ MATCH ANSWER</span><p>{answer}</p></div>}
                </>}
              </section>
            </aside>
          </section>
        </>}
        {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message">×</button></div>}
      </div>

      <footer className="site-footer"><span>KRK / LIVE MATCH CENTRE</span><span>Built for the moments between the balls.</span></footer>

      {authOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false) }}>
        <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
          <button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close sign in dialog">×</button>
          <p className="eyebrow">YOUR SEAT IS WAITING</p><h2 id="auth-title">{authMode === 'login' ? 'Welcome back.' : 'Join the match.'}</h2>
          <p className="auth-copy">Sign in to predict the next over and join the fan chat.</p>
          <form className="auth-form" onSubmit={submitAuth}>
            {authMode === 'signup' && <label>Name<input autoComplete="name" required value={authForm.name} onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })} /></label>}
            <label>Email<input type="email" autoComplete="email" required value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} /></label>
            <label>Password<input type="password" minLength="8" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} required value={authForm.password} onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })} /></label>
            {notice && <p className="form-error" role="alert">{notice}</p>}
            <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : authMode === 'login' ? 'Sign in' : 'Create account'} <span>→</span></button>
          </form>
          <p className="auth-switch">{authMode === 'login' ? 'New to the match?' : 'Already have an account?'} <button onClick={() => { setAuthMode(authMode === 'login' ? 'signup' : 'login'); setNotice('') }}>{authMode === 'login' ? 'Create account' : 'Sign in'}</button></p>
        </section>
      </div>}
    </main>
  )
}

export default App
