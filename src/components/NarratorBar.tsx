import { useEffect, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  getCurrentNarration,
  speakNarration,
  subscribeNarration,
  type NarrationStatus,
} from '../systems/narration';
import type { AudioPrefs } from '../systems/storage';

interface NarratorBarProps {
  audioPrefs: AudioPrefs;
  onToggleMute: () => void;
}

export function NarratorBar({ audioPrefs, onToggleMute }: NarratorBarProps) {
  const [status, setStatus] = useState<NarrationStatus>(getCurrentNarration());

  useEffect(() => {
    return subscribeNarration(setStatus);
  }, []);

  return (
    <div className={`narrator-bar ${status.speaking ? 'is-speaking' : ''}`} role="status" aria-live="polite">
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
          onClick={() =>
            void speakNarration(
              status.lineId,
              { ...audioPrefs, narration: true },
              status.text,
              { forceReplay: true }
            )
          }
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
  );
}
