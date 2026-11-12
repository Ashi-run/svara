import { useEffect, useRef, useState } from 'react'
import { isEnrolled, enrollVoice, reconstructVoice } from '../lib/voiceApi'

// Drop-in panel. Props: `recording` (Blob from your recorder), `targetText` (intended sentence),
// `enrollBlob` (optional longer clip of the patient's voice, 6-30 s, to create the profile).
export default function VoiceCloneReplay({ recording, targetText, enrollBlob }) {
  const [enrolled, setEnrolled] = useState(null)
  const [state, setState] = useState({ status: 'idle' })
  const audioRef = useRef(null)

  useEffect(() => { isEnrolled().then(setEnrolled).catch(() => setEnrolled(false)) }, [])
  useEffect(() => () => {
    if (state.url) URL.revokeObjectURL(state.url)
  }, [state.url])

  useEffect(() => {
    if (state.status !== 'done' || !state.url || !audioRef.current) return
    audioRef.current.currentTime = 0
    audioRef.current.play().catch(() => {
      setState(prev => ({ ...prev, msg: 'Audio is ready. Press Replay to hear it.' }))
    })
  }, [state.status, state.url])

  async function enroll() {
    setState({ status: 'busy', msg: 'Saving your voice…' })
    try { await enrollVoice(enrollBlob ?? recording); setEnrolled(true); setState({ status: 'idle' }) }
    catch (e) { setState({ status: 'error', msg: e.message }) }
  }

  async function play(autocorrect = true) {
    setState({ status: 'busy', msg: autocorrect ? 'Generating corrected speech in your voice…' : 'Re-speaking your original words…' })
    try {
      const r = await reconstructVoice(recording, targetText, undefined, { autocorrect })
      setState({ status: 'done', ...r })
    } catch (e) { setState({ status: 'error', msg: e.message }) }
  }

  function replay() {
    if (!audioRef.current) return
    audioRef.current.currentTime = 0
    audioRef.current.play().catch(() => {
      setState(prev => ({ ...prev, msg: 'Audio is ready. Press Replay to hear it.' }))
    })
  }

  return (
    <div>
      {!enrolled && <button onClick={enroll} disabled={!(enrollBlob || recording)}>Save my voice (6–30 s clip)</button>}
      {enrolled && <button onClick={() => play(true)} disabled={!recording || state.status === 'busy'}>Hear corrected speech in my voice</button>}
      {state.status === 'busy' && <p>{state.msg}</p>}
      {state.status === 'error' && <p role="alert">{state.msg}</p>}
      {state.status === 'done' && (
        <div>
          <audio ref={audioRef} src={state.url} controls style={{ width: '100%', marginTop: 8 }} />
          <button onClick={replay} style={{ marginTop: 8 }}>Replay my reconstructed voice</button>
          {state.msg && <p>{state.msg}</p>}
          <p>
          Heard: “{state.transcript}” → Corrected: “{state.correctedText}”
          {state.matchScore != null && ` (prompt match ${state.matchScore.toFixed(0)}%${state.attemptMatched ? '' : ', no close prompt'})`}
          {state.backend === 'xtts' ? ' (XTTS voice cloning active)' : ' (demo mode: XTTS voice cloning is not active)'}
          {state.edits?.length > 0 && (
            <>
              {' '}Changed: {state.edits.map((edit) => `${edit.original} → ${edit.corrected}`).join(', ')}{' '}
              <button onClick={() => play(false)}>Use my original words</button>
            </>
          )}
          </p>
        </div>
      )}
    </div>
  )
}
