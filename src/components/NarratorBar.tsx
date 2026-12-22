import { useEffect, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  getCurrentNarration,
  speakNarration,
  stopSpeaking,
  subscribeNarration,
  type NarrationStatus,
} from '../systems/narration';
import type { AudioPrefs } from '../systems/storage';

interface NarratorBarProps {
  audioPrefs: AudioPrefs;
  onToggleMute: () => void;
  onEnableNarration: () => void;
}

let persistedUserOpen = true;

export function NarratorBar({ audioPrefs, onToggleMute, onEnableNarration }: NarratorBarProps) {
  const [status, setStatus] = useState<NarrationStatus>(getCurrentNarration());
  const [userOpen, setUserOpenState] = useState(persistedUserOpen);
  const expanded = userOpen || status.speaking;

  const setUserOpen = (next: boolean) => {
    persistedUserOpen = next;
    setUserOpenState(next);
  };

  useEffect(() => {
    return subscribeNarration(setStatus);
  }, []);

  const replayFromStart = () => {
    void speakNarration(
      status.lineId,
      { ...audioPrefs, narration: true },
      status.text,
      { forceReplay: true }
    );
  };

  const handleHide = () => {
    stopSpeaking();
    setUserOpen(false);
  };

  const handleOpen = () => {
    onEnableNarration();
    setUserOpen(true);
    replayFromStart();
  };

  return (
    <div
      className={`narrator-bar ${expanded ? 'is-open' : 'is-minimized'} ${status.speaking ? 'is-speaking' : ''}`}
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        className="narrator-min-chip"
        onClick={handleOpen}
        title="Open Coach Hearty voice guide"
        aria-label="Open Coach Hearty voice guide"
        aria-expanded={expanded}
        tabIndex={expanded ? -1 : 0}
      >
        <img src={assetUrl('/game-assets/icons/badge-logo.png')} alt="" />
      </button>

      <button
        type="button"
        className="narrator-close-btn"
        onClick={handleHide}
        title="Minimize voice guide"
        aria-label="Minimize voice guide"
        aria-expanded="true"
      >
        −
      </button>
      <div className="narrator-open-body">
        <div className="narrator-avatar">
          <img src={assetUrl('/game-assets/icons/badge-logo.png')} alt="Coach Hearty" />
          {status.speaking && <span className="voice-wave" aria-hidden="true" />}
        </div>
        <div className="narrator-copy">
          <div className="narrator-label">
            <span>Coach Hearty</span>
            <span className="tts-badge">
              {status.source === 'elevenlabs' ? 'ElevenLabs Voice' : audioPrefs.narration ? 'Voice Guide On' : 'Voice Muted'}
            </span>
          </div>
          <p>{status.text}</p>
        </div>
        <div className="narrator-actions">
          <button
            type="button"
            className="narrator-btn"
            onClick={replayFromStart}
            title="Replay voice guidance"
          >
            🔊 Replay
          </button>
          <button
            type="button"
            className={`narrator-btn ${!audioPrefs.narration ? 'muted' : ''}`}
            onClick={onToggleMute}
            title={audioPrefs.narration ? 'Mute voice guide' : 'Turn on voice guide'}
          >
            {audioPrefs.narration ? '🗣️ On' : '🔇 Off'}
          </button>
        </div>
      </div>
    </div>
  );
}
