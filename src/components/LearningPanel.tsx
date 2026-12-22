import { useEffect, useRef, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import { LEARNING_VIDEOS, type LearningVideo } from '../data/gameWorld';

interface LearningPanelProps {
  rewardedVideos: string[];
  onClaimVideoCoins: (video: LearningVideo, isFirstTime: boolean) => void;
  onGoHome: () => void;
  onVideoPlaybackChange?: (playing: boolean) => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onStateChange?: (e: { data: number }) => void;
          };
        }
      ) => {
        destroy: () => void;
        loadVideoById?: (videoId: string) => void;
      };
      PlayerState?: {
        PLAYING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export function LearningPanel({
  rewardedVideos,
  onClaimVideoCoins,
  onGoHome,
  onVideoPlaybackChange,
}: LearningPanelProps) {
  const [selected, setSelected] = useState<LearningVideo>(LEARNING_VIDEOS[0]);
  const [watchedSec, setWatchedSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [manualTimerActive, setManualTimerActive] = useState(false);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [justClaimedMsg, setJustClaimedMsg] = useState('');

  const playerHostRef = useRef<HTMLDivElement | null>(null);
  const ytInstanceRef = useRef<{ destroy: () => void } | null>(null);

  const selectVideo = (v: LearningVideo) => {
    setSelected(v);
    setWatchedSec(0);
    setIsPlaying(false);
    setManualTimerActive(false);
    setQuizChoice(null);
    setJustClaimedMsg('');
    onVideoPlaybackChange?.(false);
  };

  useEffect(() => {
    let cancelled = false;

    const mountPlayer = () => {
      if (cancelled || !playerHostRef.current || !window.YT?.Player) return;
      try {
        ytInstanceRef.current?.destroy();
      } catch {
        // ignore cleanup error
      }
      const mountEl = document.createElement('div');
      playerHostRef.current.innerHTML = '';
      playerHostRef.current.appendChild(mountEl);

      ytInstanceRef.current = new window.YT.Player(mountEl, {
        videoId: selected.youtubeId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onStateChange: (ev) => {
            if (!cancelled) {
              const playing = ev.data === 1;
              setIsPlaying(playing);
              // Keep BGM paused while the video is playing or buffering.
              onVideoPlaybackChange?.(playing || ev.data === 3);
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      mountPlayer();
    } else {
      const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
      const prevCb = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCb?.();
        mountPlayer();
      };
    }

    return () => {
      cancelled = true;
      onVideoPlaybackChange?.(false);
      try {
        ytInstanceRef.current?.destroy();
        ytInstanceRef.current = null;
      } catch {
        // ignore
      }
    };
  }, [selected.youtubeId, onVideoPlaybackChange]);

  useEffect(() => {
    if (!isPlaying && !manualTimerActive) return;
    const t = window.setInterval(() => {
      setWatchedSec((s) => Math.min(selected.watchSecondsRequired, s + 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [isPlaying, manualTimerActive, selected.watchSecondsRequired]);

  const alreadyClaimedMain = rewardedVideos.includes(selected.id);
  const watchComplete = watchedSec >= selected.watchSecondsRequired;
  const quizCorrect = quizChoice === selected.quizQuestion.correctIndex;
  const canClaim = watchComplete && quizCorrect && !justClaimedMsg;
  const progressPct = Math.min(100, Math.round((watchedSec / selected.watchSecondsRequired) * 100));

  const handleClaim = () => {
    if (!canClaim) return;
    const isFirst = !alreadyClaimedMain;
    onClaimVideoCoins(selected, isFirst);
    setJustClaimedMsg(
      isFirst
        ? `🎉 Hooray! You earned +${selected.coinReward} Coins!`
        : '🎉 Awesome review! You earned +5 Bonus Coins!'
    );
  };

  return (
    <section className="feature-page learn-page">
      <div className="page-header-card purple-theme">
        <div className="page-header-title">
          <img src={assetUrl('/game-assets/icons/icon-learn.png')} alt="" className="page-header-icon" />
          <div>
            <h2>🎬 Fun Health & Obesity Awareness Videos</h2>
            <p>Watch a video, learn healthy habits, and answer 1 fun question to earn Coins!</p>
          </div>
        </div>
        <button type="button" className="candy-btn back-room-btn" onClick={onGoHome}>
          🏠 Back to My Room
        </button>
      </div>

      <div className="learn-page-grid">
        {/* Left: Widescreen Video Theater */}
        <div className="kids-card learn-theater-card">
          <div className="yt-responsive-frame" ref={playerHostRef} />

          <div className="watch-progress-box">
            <div className="watch-progress-top">
              <span>
                ⏱️ Watch Meter: <strong>{watchedSec}s</strong> / {selected.watchSecondsRequired}s
                {isPlaying ? ' (Playing ●)' : ''}
              </span>
              {!watchComplete && !isPlaying && (
                <button
                  type="button"
                  className="watch-timer-helper"
                  onClick={() => setManualTimerActive((a) => !a)}
                >
                  {manualTimerActive ? '⏸ Pause Timer' : '▶ Start Watch Timer'}
                </button>
              )}
              {watchComplete && <span className="watch-done-tag">🌟 Watch Goal Complete!</span>}
            </div>
            <div className="watch-bar-track">
              <div className="watch-bar-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <p className="video-summary-text">{selected.summary}</p>
          <ul className="video-takeaways">
            {selected.takeaways.map((t, idx) => (
              <li key={idx}>🌟 {t}</li>
            ))}
          </ul>
        </div>

        {/* Right: Episode List + Quick Coin Check */}
        <div className="learn-side-col">
          <div className="kids-card">
            <h3>📺 Pick an Episode</h3>
            <div className="video-selector-list">
              {LEARNING_VIDEOS.map((v) => {
                const done = rewardedVideos.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    className={`video-pill-card ${selected.id === v.id ? 'active' : ''}`}
                    onClick={() => selectVideo(v)}
                  >
                    <span className="vid-badge">{done ? '✅' : '▶️'}</span>
                    <div className="vid-meta">
                      <strong>{v.title}</strong>
                      <small>
                        {v.badge} • {v.durationLabel} • {done ? '+5 🪙 Review' : `+${v.coinReward} 🪙`}
                      </small>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="kids-card video-quiz-card">
            <h3>🧠 Coin Bonus Question</h3>
            <p className="quiz-prompt-text">{selected.quizQuestion.prompt}</p>
            <div className="video-quiz-opts">
              {selected.quizQuestion.options.map((opt, idx) => {
                const picked = quizChoice === idx;
                const isRight = idx === selected.quizQuestion.correctIndex;
                const cls = picked ? (isRight ? 'correct' : 'wrong') : '';
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`quiz-opt-btn ${cls}`}
                    onClick={() => setQuizChoice(idx)}
                  >
                    <span>{picked ? (isRight ? '✅' : '❌') : '⭐'}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {justClaimedMsg ? (
              <div className="claimed-banner">{justClaimedMsg}</div>
            ) : (
              <button
                type="button"
                className={`candy-btn full-w ${canClaim ? 'gold' : 'disabled'}`}
                disabled={!canClaim}
                onClick={handleClaim}
              >
                {!watchComplete
                  ? `🎬 Watch ${selected.watchSecondsRequired - watchedSec}s more to unlock!`
                  : !quizCorrect
                  ? '🧠 Tap the right answer above to earn Coins!'
                  : alreadyClaimedMain
                  ? '🪙 Claim +5 Bonus Coins!'
                  : `🪙 Claim +${selected.coinReward} Coins!`}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
