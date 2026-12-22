import { useMemo, useState } from 'react';
import type { AudioPrefs, GameStats } from '../systems/storage';
import type { Look } from '../game/rig';
import { KidsRoomStage } from './KidsRoomStage';

interface SettingsPanelProps {
  characterName: string;
  look: Look;
  stats: GameStats;
  audioPrefs: AudioPrefs;
  onEditCharacter: () => void;
  onUpdateAudio: (patch: Partial<AudioPrefs>) => void;
  onReplayNarration: () => void;
  onResetGame: () => void;
  onGoHome: () => void;
}

export function SettingsPanel({
  characterName,
  look,
  stats,
  audioPrefs,
  onEditCharacter,
  onUpdateAudio,
  onReplayNarration,
  onResetGame,
  onGoHome,
}: SettingsPanelProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const previewProps = useMemo(
    () => ({
      mode: 'studio' as const,
      characterName,
      look,
      exercise: 'standing' as const,
      placedDecorations: [],
    }),
    [characterName, look]
  );

  return (
    <section className="feature-page settings-page">
      <div className="page-header-card sky-theme">
        <div className="page-header-title">
          <span className="page-header-emoji">⚙️</span>
          <div>
            <h2>Hero Profile & Sound Settings</h2>
            <p>Change your character’s look & name anytime, or adjust Coach Hearty’s voice!</p>
          </div>
        </div>
        <button type="button" className="candy-btn back-room-btn" onClick={onGoHome}>
          🏠 Back to My Room
        </button>
      </div>

      <div className="settings-page-grid">
        {/* Left: Hero Profile Preview Card */}
        <div className="kids-card hero-settings-card">
          <div className="settings-stage-preview">
            <KidsRoomStage sceneProps={previewProps} fullScreen={false} />
          </div>
          <div className="hero-summary-pills">
            <span className="summary-pill">🍽️ {stats.mealsEaten} Meals Eaten</span>
            <span className="summary-pill">🏃 {stats.workoutsDone} Workouts</span>
          </div>
          <button type="button" className="candy-btn blue full-w" onClick={onEditCharacter}>
            👕 Customize My Character & Name
          </button>
        </div>

        {/* Right: Friendly Sound & Game Controls */}
        <div className="settings-right-col">
          <div className="kids-card">
            <h3>🔊 Voice & Sound Fun</h3>

            <div className="setting-toggle-row">
              <div>
                <strong>🗣️ Coach Hearty Voice Guide</strong>
                <small>Reads helpful tips out loud while you play!</small>
              </div>
              <button
                type="button"
                className={`pill-switch ${audioPrefs.narration ? 'on' : 'off'}`}
                onClick={() => onUpdateAudio({ narration: !audioPrefs.narration })}
              >
                {audioPrefs.narration ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="setting-toggle-row">
              <div>
                <strong>🎵 Sound Effects</strong>
                <small>Fun chimes for coins, meals, and workouts!</small>
              </div>
              <button
                type="button"
                className={`pill-switch ${audioPrefs.sfx ? 'on' : 'off'}`}
                onClick={() => onUpdateAudio({ sfx: !audioPrefs.sfx })}
              >
                {audioPrefs.sfx ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="setting-toggle-row">
              <div>
                <strong>🎶 Background Music</strong>
                <small>Soft backyard tune that keeps playing as you explore!</small>
              </div>
              <button
                type="button"
                className={`pill-switch ${audioPrefs.music ? 'on' : 'off'}`}
                onClick={() => onUpdateAudio({ music: !audioPrefs.music })}
              >
                {audioPrefs.music ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="setting-slider-row">
              <label htmlFor="vol-range">
                🔉 Voice Volume: <strong>{Math.round(audioPrefs.volume * 100)}%</strong>
              </label>
              <input
                id="vol-range"
                type="range"
                min={0}
                max={100}
                value={Math.round(audioPrefs.volume * 100)}
                onChange={(e) => onUpdateAudio({ volume: Number(e.target.value) / 100 })}
              />
            </div>

            <div className="setting-slider-row">
              <label htmlFor="music-vol-range">
                🎵 Music Volume: <strong>{Math.round(audioPrefs.musicVolume * 100)}%</strong>
              </label>
              <input
                id="music-vol-range"
                type="range"
                min={0}
                max={100}
                value={Math.round(audioPrefs.musicVolume * 100)}
                onChange={(e) => onUpdateAudio({ musicVolume: Number(e.target.value) / 100 })}
              />
            </div>

            <button type="button" className="candy-btn gold full-w" onClick={onReplayNarration}>
              🔊 Replay Coach Hearty’s Tip
            </button>
          </div>

          <div className="kids-card danger-card">
            <h3>🌈 Start a Brand-New Adventure</h3>
            <p>Want to create a brand-new hero and reset your room from the beginning?</p>
            {!confirmReset ? (
              <button type="button" className="candy-btn red-soft" onClick={() => setConfirmReset(true)}>
                🔄 Start Over
              </button>
            ) : (
              <div className="reset-confirm-box">
                <p>
                  <strong>Are you sure?</strong> This resets your hero, coins, and decorations!
                </p>
                <div className="reset-confirm-btns">
                  <button type="button" className="candy-btn blue" onClick={() => setConfirmReset(false)}>
                    Keep My Hero!
                  </button>
                  <button
                    type="button"
                    className="candy-btn red"
                    onClick={() => {
                      setConfirmReset(false);
                      onResetGame();
                    }}
                  >
                    Yes, Start New!
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
