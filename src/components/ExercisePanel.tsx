import { useMemo } from 'react';
import { assetUrl } from '../utils/assetUrl';
import { EXERCISES, type ExerciseId } from '../game/rig';
import { getFullnessZone } from '../data/gameWorld';
import type { GameStats } from '../systems/storage';
import type { FloatingNoticeEvent, KidsRoomSceneProps } from '../game/KidsRoomScene';
import { KidsRoomStage } from './KidsRoomStage';

interface ExercisePanelProps {
  sceneProps: KidsRoomSceneProps;
  noticeEvent: FloatingNoticeEvent | null;
  activeExercise: ExerciseId;
  stats: GameStats;
  onSelectExercise: (ex: ExerciseId) => void;
  onQuickWorkoutBurst: (ex: ExerciseId) => void;
  onGoHome: () => void;
}

const gifUrl = (g: 'male' | 'female', b: 'healthy' | 'medium' | 'obesity', e: ExerciseId) =>
  assetUrl(`/game-assets/exercises/${g}/${b}/${e}.gif`);

export function ExercisePanel({
  sceneProps,
  noticeEvent,
  activeExercise,
  stats,
  onSelectExercise,
  onQuickWorkoutBurst,
  onGoHome,
}: ExercisePanelProps) {
  const zone = getFullnessZone(stats.fullness);
  const lowFullnessRisk = stats.fullness <= 25;
  const lowStaminaRisk = stats.stamina <= 20;
  const { gender, body } = sceneProps.look;
  const workoutSceneProps = useMemo(
    () => ({
      ...sceneProps,
      mode: 'exercise' as const,
      placedDecorations: [],
      decorationPositions: {},
    }),
    [sceneProps]
  );

  return (
    <section className="feature-page exercise-page">
      <div className="page-header-card orange-theme">
        <div className="page-header-title">
          <img src={assetUrl('/game-assets/icons/icon-exercise.png')} alt="" className="page-header-icon" />
          <div>
            <h2>🏃 Active Exercise Zone</h2>
            <p>Pick a fun exercise to burn extra fullness, stay healthy, and earn shiny Coins!</p>
          </div>
        </div>
        <button type="button" className="candy-btn back-room-btn" onClick={onGoHome}>
          🏠 Back to My Room
        </button>
      </div>

      <div className="exercise-page-grid">
        {/* Left: Live Animated Hero Workout Stage */}
        <div className="exercise-stage-col">
          <div className="kids-card live-workout-card">
            <div className="workout-stage-box">
              <KidsRoomStage sceneProps={workoutSceneProps} fullScreen={false} noticeEvent={noticeEvent} />
            </div>

            {lowFullnessRisk && (
              <div className="safety-alert danger">
                <strong>⚠️ Too Hungry to Exercise Hard!</strong>
                <p>
                  Your tummy is in the <strong>Red Hungry Zone ({Math.round(stats.fullness)}%)</strong>! Working out
                  without food energy hurts your ❤️ Hearts. Visit the Fridge first!
                </p>
              </div>
            )}

            {!lowFullnessRisk && lowStaminaRisk && (
              <div className="safety-alert warn">
                <strong>😮‍💨 Time for a Rest Break ({Math.round(stats.stamina)}% Energy)!</strong>
                <p>
                  Exercising too much without resting drains your ❤️ Hearts! Tap <strong>Rest & Breathe</strong> to
                  recharge!
                </p>
              </div>
            )}

            {!lowFullnessRisk && !lowStaminaRisk && (
              <div className={`safety-alert ${zone.zone === 'overfull' ? 'good' : 'info'}`}>
                <strong>
                  {zone.zone === 'overfull'
                    ? '🔥 Great Time to Burn Extra Fullness!'
                    : '🌟 Ready for Healthy Movement!'}
                </strong>
                <p>
                  {zone.zone === 'overfull'
                    ? `Your tummy is Overfull (${Math.round(stats.fullness)}%). Exercising brings you back into the Healthy Green Zone!`
                    : 'Moving your body keeps your heart strong and earns +Coins! Remember to rest when energy gets low.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Big Kid-Friendly Exercise Cards */}
        <div className="kids-card exercise-choices-card">
          <h3>🎯 Choose What Your Hero Does</h3>
          <div className="exercise-cards-list">
            {EXERCISES.map((ex) => {
              const isSelected = activeExercise === ex.id;
              const isResting = ex.id === 'standing';
              return (
                <div key={ex.id} className={`exercise-choice-card ${isSelected ? 'active' : ''}`}>
                  <img
                    src={gifUrl(gender, body, ex.id)}
                    alt={ex.label}
                    className="exercise-choice-gif"
                  />
                  <div className="exercise-choice-body">
                    <div className="ex-title-row">
                      <strong>
                        {ex.icon} {isResting ? 'Rest & Breathe' : ex.label}
                      </strong>
                      {isSelected && <span className="live-pill">● Doing Now!</span>}
                    </div>
                    <p>
                      {isResting
                        ? 'Stand and relax to recharge your ⚡ Energy bar!'
                        : ex.description}
                    </p>
                    {!isResting && (
                      <div className="ex-metrics-tags">
                        <span className="ex-tag burn">🔥 Burn {Math.round(ex.kcalPerSec * 10)}</span>
                        <span className="ex-tag drain">⚡ Energy -{Math.round(ex.energyDrainPerSec * 12)}</span>
                        <span className="ex-tag coin">🪙 +Coins</span>
                      </div>
                    )}
                  </div>
                  <div className="exercise-choice-actions">
                    <button
                      type="button"
                      className={`candy-btn small ${isSelected && !isResting ? 'red' : 'blue'}`}
                      onClick={() => onSelectExercise(isSelected && !isResting ? 'standing' : ex.id)}
                    >
                      {isResting
                        ? isSelected
                          ? '😌 Resting'
                          : '🛑 Rest Now'
                        : isSelected
                        ? '⏹ Stop'
                        : '▶ Start'}
                    </button>
                    {!isResting && (
                      <button
                        type="button"
                        className="candy-btn small gold"
                        onClick={() => onQuickWorkoutBurst(ex.id)}
                      >
                        ⚡ Quick Set!
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
