import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import type { FoodItem } from '../data/gameAssets';
import {
  bodyStateFromWeight,
  getAutoCharacterExpression,
  type LearningVideo,
  type MealEvaluation,
  type RoomDecoration,
} from '../data/gameWorld';
import { EXERCISES, type ExerciseId, type Look } from '../game/rig';
import type { FloatingNoticeEvent, MealBatchAnim } from '../game/KidsRoomScene';
import {
  clampCoins,
  clampPct,
  clearEncryptedState,
  createInitialGameState,
  loadEncryptedState,
  saveEncryptedState,
  type AudioPrefs,
  type SavedGameState,
} from '../systems/storage';
import {
  getCurrentNarration,
  playSfx,
  speakNarration,
  stopSpeaking,
  subscribeNarration,
  type NarrationLineId,
} from '../systems/narration';
import { pauseBgm, setBgmDucked, setBgmVideoPlaying, startBgm, syncBgm } from '../systems/bgm';
import { StatusHud } from '../components/StatusHud';
import { KidsRoomStage } from '../components/KidsRoomStage';
import { NarratorBar } from '../components/NarratorBar';
import { CharacterCreatorModal } from '../components/CharacterCreatorModal';
import { FridgePanel } from '../components/FridgePanel';
import { ExercisePanel } from '../components/ExercisePanel';
import { StorePanel } from '../components/StorePanel';
import { LearningPanel } from '../components/LearningPanel';
import { SettingsPanel } from '../components/SettingsPanel';
import '../styles/kidsGame.css';

export type PageId = 'room' | 'fridge' | 'exercise' | 'store' | 'learn' | 'settings';

export function KidsObesityGame() {
  const [state, setState] = useState<SavedGameState>(createInitialGameState);
  const [loaded, setLoaded] = useState(false);
  const [activePage, setActivePage] = useState<PageId>('room');
  const [editingCharacter, setEditingCharacter] = useState(false);
  const [mealAnim, setMealAnim] = useState<MealBatchAnim | null>(null);
  const [noticeEvent, setNoticeEvent] = useState<FloatingNoticeEvent | null>(null);
  const [moodOverride, setMoodOverride] = useState<string | null>(null);

  const exerciseTickCount = useRef(0);
  const overworkWarnStreak = useRef(0);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // 1. Load encrypted save on startup
  useEffect(() => {
    let active = true;
    loadEncryptedState().then((restored) => {
      if (!active) return;
      setState(restored);
      setLoaded(true);
      if (!restored.character.created) {
        setEditingCharacter(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // 2. Auto-encrypt & persist every state update after initial load
  useEffect(() => {
    if (!loaded) return;
    void saveEncryptedState(state);
  }, [state, loaded]);

  // Background music stays alive across pages and only pauses for videos / mute.
  useEffect(() => {
    if (!loaded) return;
    startBgm(stateRef.current.audio);
    const unsub = subscribeNarration((status) => setBgmDucked(status.speaking));
    return () => {
      unsub();
      pauseBgm();
    };
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    syncBgm(state.audio);
  }, [loaded, state.audio]);

  const triggerNotice = useCallback((lines: { text: string; color: string }[]) => {
    setNoticeEvent((prev) => ({ seq: (prev?.seq ?? 0) + 1, lines }));
  }, []);

  const narrate = useCallback(
    (lineId: NarrationLineId, customText?: string) => {
      void speakNarration(lineId, state.audio, customText);
    },
    [state.audio]
  );

  // 3. Gentle passive hunger drift every 25s while playing
  useEffect(() => {
    if (!loaded || !state.character.created || editingCharacter) return;
    const timer = window.setInterval(() => {
      setState((prev) => {
        if (prev.activeExercise !== 'standing') return prev;
        const nextFullness = clampPct(Math.max(12, prev.stats.fullness - 1));
        return {
          ...prev,
          stats: {
            ...prev.stats,
            fullness: nextFullness,
          },
        };
      });
    }, 25000);
    return () => window.clearInterval(timer);
  }, [loaded, state.character.created, editingCharacter]);

  // 4. Active Exercise & Rest Stamina Loop
  useEffect(() => {
    if (!loaded || !state.character.created || editingCharacter) return;

    const exOpt = EXERCISES.find((e) => e.id === state.activeExercise) ?? EXERCISES[0];

    if (exOpt.id === 'standing') {
      overworkWarnStreak.current = 0;
      if (state.stats.stamina >= 100) return;
      const restTimer = window.setInterval(() => {
        setState((prev) => {
          if (prev.activeExercise !== 'standing' || prev.stats.stamina >= 100) return prev;
          return {
            ...prev,
            stats: {
              ...prev.stats,
              stamina: clampPct(prev.stats.stamina + 8),
            },
          };
        });
      }, 1400);
      return () => window.clearInterval(restTimer);
    }

    const timer = window.setInterval(() => {
      const snap = stateRef.current;
      const curEx = EXERCISES.find((e) => e.id === snap.activeExercise);
      if (!curEx || curEx.id === 'standing') return;

      const tooHungry = snap.stats.fullness <= 25;
      const tooTired = snap.stats.stamina <= 18;

      if (tooHungry || tooTired) {
        overworkWarnStreak.current += 1;
        const heartLoss = tooHungry ? 5 : 6;
        const shouldAutoStop = overworkWarnStreak.current >= 2 || snap.stats.stamina <= 6;

        playSfx('warn', snap.audio);
        triggerNotice([
          {
            text: tooHungry ? `⚠️ Too Hungry! -${heartLoss} ❤️` : `😮‍💨 Exercised Too Much! -${heartLoss} ❤️`,
            color: '#dc2626',
          },
        ]);
        void speakNarration(
          tooHungry ? 'exercise_low_energy' : 'exercise_too_much',
          snap.audio
        );

        setState((prev) => ({
          ...prev,
          activeExercise: shouldAutoStop ? 'standing' : prev.activeExercise,
          stats: {
            ...prev.stats,
            hearts: clampPct(prev.stats.hearts - heartLoss),
            stamina: clampPct(prev.stats.stamina - 6),
          },
        }));
        return;
      }

      overworkWarnStreak.current = 0;
      exerciseTickCount.current += 1;
      const fullnessBurn = Math.max(1.6, curEx.kcalPerSec * 1.35);
      const weightBurn = Math.max(0.8, curEx.kcalPerSec * 0.95);
      const staminaDrain = Math.max(3, curEx.energyDrainPerSec * 10);
      const awardCoin = exerciseTickCount.current % 2 === 0 ? 4 : 0;

      if (awardCoin > 0) {
        playSfx('coin', snap.audio);
        triggerNotice([
          { text: `-${Math.round(fullnessBurn)}% Fullness 🔥`, color: '#0284c7' },
          { text: `+${awardCoin} 🪙 Coins`, color: '#d97706' },
        ]);
      }

      setState((prev) => {
        const nextWeight = clampPct(Math.max(14, prev.stats.weightScore - weightBurn));
        const nextBody = bodyStateFromWeight(nextWeight);
        return {
          ...prev,
          character: {
            ...prev.character,
            look: {
              ...prev.character.look,
              body: nextBody,
            },
          },
          stats: {
            ...prev.stats,
            fullness: clampPct(Math.max(16, prev.stats.fullness - fullnessBurn)),
            stamina: clampPct(prev.stats.stamina - staminaDrain),
            weightScore: nextWeight,
            hearts: clampPct(prev.stats.hearts + 1.5),
            coins: clampCoins(prev.stats.coins + awardCoin),
            workoutsDone: prev.stats.workoutsDone + (awardCoin > 0 ? 1 : 0),
          },
        };
      });
    }, 1600);

    return () => window.clearInterval(timer);
  }, [loaded, state.character.created, state.activeExercise, state.stats.stamina, editingCharacter, triggerNotice]);

  // Switch page + spoken guidance
  const handleSelectPage = (page: PageId) => {
    playSfx('pop', state.audio);
    setActivePage(page);
    if (page === 'room') narrate('room_welcome');
    else if (page === 'fridge') narrate('fridge_guide');
    else if (page === 'exercise') narrate('exercise_guide');
    else if (page === 'store') narrate('store_guide');
    else if (page === 'learn') narrate('learn_guide');
    else if (page === 'settings') narrate('settings_guide');
  };

  // Save character from Creator (first time -> enters full-screen Home Room!)
  const handleSaveCharacter = (name: string, look: Look) => {
    const body = bodyStateFromWeight(state.stats.weightScore);
    const wasFirstTime = !state.character.created;
    playSfx('cheer', state.audio);
    setState((prev) => ({
      ...prev,
      character: {
        name,
        created: true,
        look: { ...look, body },
      },
      activeExercise: 'standing',
    }));
    setEditingCharacter(false);
    if (wasFirstTime) {
      setActivePage('room');
    }
    narrate(
      'room_welcome',
      wasFirstTime
        ? `Hi ${name}! Welcome to your cozy room! Tap any colorful button on the sidebar to eat, exercise, shop, or learn!`
        : `Looking super cool, ${name}! Your new look is ready!`
    );
  };

  // Eat Meal Dish Together & Rate Diet
  const handleEatMealDish = (foods: FoodItem[], evaluation: MealEvaluation) => {
    if (evaluation.heartDelta >= 0 && evaluation.newZone === 'healthy') {
      playSfx('eat', state.audio);
      if (evaluation.coinsEarned > 0) {
        window.setTimeout(() => playSfx('coin', state.audio), 320);
      }
    } else {
      playSfx('warn', state.audio);
    }

    setMealAnim((prev) => ({
      seq: (prev?.seq ?? 0) + 1,
      foods,
      stars: evaluation.stars,
      heartDelta: evaluation.heartDelta,
      coinsEarned: evaluation.coinsEarned,
    }));

    setMoodOverride(
      evaluation.newZone === 'overfull'
        ? 'worried'
        : evaluation.stars >= 4
        ? 'excited'
        : evaluation.heartDelta < 0
        ? 'sad'
        : 'happy'
    );
    window.setTimeout(() => setMoodOverride(null), 4500);

    setState((prev) => {
      const nextWeight = clampPct(Math.max(14, prev.stats.weightScore + evaluation.weightDelta));
      const nextBody = bodyStateFromWeight(nextWeight);
      return {
        ...prev,
        activeExercise: 'standing',
        character: {
          ...prev.character,
          look: {
            ...prev.character.look,
            body: nextBody,
          },
        },
        stats: {
          ...prev.stats,
          fullness: clampPct(evaluation.newFullness),
          hearts: clampPct(prev.stats.hearts + evaluation.heartDelta),
          stamina: clampPct(prev.stats.stamina + 18),
          weightScore: nextWeight,
          coins: clampCoins(prev.stats.coins + evaluation.coinsEarned),
          mealsEaten: prev.stats.mealsEaten + 1,
        },
      };
    });

    narrate(evaluation.narrationKey);
  };

  const handleSelectExercise = (ex: ExerciseId) => {
    playSfx('pop', state.audio);
    setState((prev) => ({ ...prev, activeExercise: ex }));
    if (ex !== 'standing') {
      if (state.stats.fullness <= 25) {
        narrate('exercise_low_energy');
      } else if (state.stats.stamina <= 20) {
        narrate('exercise_too_much');
      }
    }
  };

  const handleQuickWorkoutBurst = (ex: ExerciseId) => {
    const exOpt = EXERCISES.find((e) => e.id === ex);
    if (!exOpt || exOpt.id === 'standing') return;

    const tooHungry = state.stats.fullness <= 25;
    const tooTired = state.stats.stamina <= 20;

    if (tooHungry || tooTired) {
      const penalty = tooHungry ? 7 : 8;
      playSfx('warn', state.audio);
      triggerNotice([
        {
          text: tooHungry ? `⚠️ Empty Tummy! -${penalty} ❤️` : `😮‍💨 Over-Exercised! -${penalty} ❤️`,
          color: '#dc2626',
        },
      ]);
      setState((prev) => ({
        ...prev,
        activeExercise: 'standing',
        stats: {
          ...prev.stats,
          hearts: clampPct(prev.stats.hearts - penalty),
          stamina: clampPct(prev.stats.stamina - 8),
        },
      }));
      narrate(tooHungry ? 'exercise_low_energy' : 'exercise_too_much');
      return;
    }

    const fullnessBurn = Math.round(exOpt.kcalPerSec * 4.2 + 4);
    const weightBurn = Math.round(exOpt.kcalPerSec * 2.8 + 2);
    const staminaCost = Math.round(exOpt.energyDrainPerSec * 24 + 8);
    const coinsReward = 8;

    playSfx('cheer', state.audio);
    setState((prev) => {
      const nextWeight = clampPct(Math.max(14, prev.stats.weightScore - weightBurn));
      const nextBody = bodyStateFromWeight(nextWeight);
      return {
        ...prev,
        activeExercise: ex,
        character: {
          ...prev.character,
          look: {
            ...prev.character.look,
            body: nextBody,
          },
        },
        stats: {
          ...prev.stats,
          fullness: clampPct(Math.max(16, prev.stats.fullness - fullnessBurn)),
          stamina: clampPct(prev.stats.stamina - staminaCost),
          weightScore: nextWeight,
          hearts: clampPct(prev.stats.hearts + 4),
          coins: clampCoins(prev.stats.coins + coinsReward),
          workoutsDone: prev.stats.workoutsDone + 1,
        },
      };
    });

    triggerNotice([
      { text: `-${fullnessBurn}% Fullness 🔥`, color: '#0284c7' },
      { text: '+4 ❤️ Hearts', color: '#16a34a' },
      { text: `+${coinsReward} 🪙 Coins`, color: '#d97706' },
    ]);
    narrate('exercise_great');
  };

  const handleBuyDecoration = (item: RoomDecoration) => {
    if (state.stats.coins < item.price || state.ownedDecorations.includes(item.id)) return;
    playSfx('buy', state.audio);
    setState((prev) => {
      if (prev.stats.coins < item.price || prev.ownedDecorations.includes(item.id)) return prev;
      return {
        ...prev,
        stats: {
          ...prev.stats,
          coins: clampCoins(prev.stats.coins - item.price),
        },
        ownedDecorations: [...prev.ownedDecorations, item.id],
        placedDecorations: prev.placedDecorations.includes(item.id)
          ? prev.placedDecorations
          : [...prev.placedDecorations, item.id],
      };
    });
    triggerNotice([{ text: `✨ Placed ${item.name}!`, color: '#7c3aed' }]);
    narrate('store_bought');
  };

  const handleTogglePlaceDecoration = (id: string) => {
    playSfx('pop', state.audio);
    setState((prev) => {
      if (!prev.ownedDecorations.includes(id)) return prev;
      const isPlaced = prev.placedDecorations.includes(id);
      return {
        ...prev,
        placedDecorations: isPlaced
          ? prev.placedDecorations.filter((x) => x !== id)
          : [...prev.placedDecorations, id],
        decorationPositions: isPlaced
          ? Object.fromEntries(Object.entries(prev.decorationPositions ?? {}).filter(([key]) => key !== id))
          : (prev.decorationPositions ?? {}),
      };
    });
  };

  const handleMoveDecoration = (id: string, x: number, y: number) => {
    setState((prev) => {
      if (!prev.placedDecorations.includes(id)) return prev;
      return {
        ...prev,
        decorationPositions: {
          ...(prev.decorationPositions ?? {}),
          [id]: { x, y },
        },
      };
    });
  };

  const handleClaimVideoCoins = (video: LearningVideo, isFirstTime: boolean) => {
    const reward = isFirstTime ? video.coinReward : 5;
    playSfx('cheer', state.audio);
    setState((prev) => ({
      ...prev,
      stats: {
        ...prev.stats,
        coins: clampCoins(prev.stats.coins + reward),
      },
      rewardedVideos: prev.rewardedVideos.includes(video.id)
        ? prev.rewardedVideos
        : [...prev.rewardedVideos, video.id],
    }));
    triggerNotice([{ text: `🎬 +${reward} 🪙 Learning Coins!`, color: '#d97706' }]);
    narrate('learn_reward');
  };

  const handleUpdateAudio = (patch: Partial<AudioPrefs>) => {
    if (patch.narration === false || (patch.volume !== undefined && patch.volume <= 0)) {
      stopSpeaking();
    }
    setState((prev) => ({
      ...prev,
      audio: { ...prev.audio, ...patch },
    }));
  };

  const handleVideoPlaybackChange = useCallback((playing: boolean) => {
    setBgmVideoPlaying(playing);
  }, []);

  const handleResetGame = () => {
    stopSpeaking();
    clearEncryptedState();
    const fresh = createInitialGameState();
    setState(fresh);
    setEditingCharacter(true);
    setActivePage('room');
  };

  const effectiveLook: Look = useMemo(() => {
    const expr = getAutoCharacterExpression({
      hearts: state.stats.hearts,
      fullness: state.stats.fullness,
      stamina: state.stats.stamina,
      weightScore: state.stats.weightScore,
      activeExercise: state.activeExercise,
      transientMood: moodOverride,
    });
    return {
      ...state.character.look,
      expr,
    };
  }, [
    state.character.look,
    state.stats.hearts,
    state.stats.stamina,
    state.stats.fullness,
    state.stats.weightScore,
    state.activeExercise,
    moodOverride,
  ]);

  const roomSceneProps = useMemo(
    () => ({
      mode: 'room' as const,
      characterName: state.character.name,
      look: effectiveLook,
      exercise: state.activeExercise,
      placedDecorations: state.placedDecorations,
      decorationPositions: state.decorationPositions ?? {},
    }),
    [state.character.name, effectiveLook, state.activeExercise, state.placedDecorations, state.decorationPositions]
  );

  if (!loaded) {
    return (
      <div className="kids-loading-screen">
        <img src={assetUrl('/game-assets/icons/badge-logo.png')} alt="" />
        <h2>Loading HappyPlate Kids…</h2>
      </div>
    );
  }

  const navItems: {
    id: PageId;
    label: string;
    theme: string;
    icon?: string;
    img?: string;
  }[] = [
    { id: 'room', label: 'My Room', theme: 'sun', icon: '🏠' },
    { id: 'fridge', label: 'Fridge', theme: 'teal', img: assetUrl('/game-assets/icons/icon-fridge.png') },
    { id: 'exercise', label: 'Exercise', theme: 'orange', img: assetUrl('/game-assets/icons/icon-exercise.png') },
    { id: 'store', label: 'Store', theme: 'pink', img: assetUrl('/game-assets/icons/icon-store.png') },
    { id: 'learn', label: 'Videos', theme: 'purple', img: assetUrl('/game-assets/icons/icon-learn.png') },
    { id: 'settings', label: 'Settings', theme: 'sky', icon: '⚙️' },
  ];

  const isHomeRoom = activePage === 'room';

  return (
    <div className={`kids-game-app ${isHomeRoom ? 'mode-fullscreen-room' : 'mode-feature-page'}`}>
      {/* Full-Screen Kids Bedroom Canvas Layer when on Home Room */}
      {isHomeRoom && (
        <div className="fullscreen-room-backdrop">
          <KidsRoomStage
            sceneProps={roomSceneProps}
            fullScreen={true}
            mealAnim={mealAnim}
            noticeEvent={noticeEvent}
            onDecorationMoved={handleMoveDecoration}
          />
        </div>
      )}

      {/* Top Kid-Friendly Status Bar */}
      <StatusHud
        characterName={state.character.name}
        bodyState={state.character.look.body}
        stats={state.stats}
        onOpenCharacterSettings={() => {
          playSfx('pop', state.audio);
          setEditingCharacter(true);
          narrate('creator_welcome');
        }}
      />

      {/* Main Content Area: Sidebar Action Buttons + Either Full-Screen Room Overlays OR Dedicated Feature Page */}
      <div className="kids-shell-body">
        <nav className="kids-sidebar" aria-label="Game Action Sidebar">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-nav-btn theme-${item.theme} ${activePage === item.id ? 'active' : ''}`}
              onClick={() => handleSelectPage(item.id)}
            >
              {item.img ? (
                <img src={item.img} alt="" className="nav-custom-icon" />
              ) : (
                <span className="nav-emoji-icon">{item.icon}</span>
              )}
              <span className="nav-btn-label">{item.label}</span>
            </button>
          ))}
        </nav>

        {isHomeRoom ? (
          <div className="room-overlay-layer">
            {/* Floating Room Wellness & Exercise Stop Pill */}
            <div className="room-floating-pills">
              {state.activeExercise !== 'standing' && (
                <button
                  type="button"
                  className="candy-btn red small"
                  onClick={() => handleSelectExercise('standing')}
                >
                  🛑 Stop Exercising & Rest
                </button>
              )}
            </div>

            {/* Floating Coach Hearty Voice Guide Bubble at Bottom */}
            <div className="room-floating-narrator">
              <NarratorBar
                audioPrefs={state.audio}
                onToggleMute={() => handleUpdateAudio({ narration: !state.audio.narration })}
                onEnableNarration={() => handleUpdateAudio({ narration: true })}
              />
            </div>
          </div>
        ) : (
          <main className="dedicated-page-container">
            {activePage === 'fridge' && (
              <FridgePanel
                currentFullness={state.stats.fullness}
                onEatDish={handleEatMealDish}
                onAddFoodSfx={() => playSfx('pop', state.audio)}
                onGoHome={() => handleSelectPage('room')}
              />
            )}

            {activePage === 'exercise' && (
              <ExercisePanel
                sceneProps={roomSceneProps}
                noticeEvent={noticeEvent}
                activeExercise={state.activeExercise}
                stats={state.stats}
                onSelectExercise={handleSelectExercise}
                onQuickWorkoutBurst={handleQuickWorkoutBurst}
                onGoHome={() => handleSelectPage('room')}
              />
            )}

            {activePage === 'store' && (
              <StorePanel
                coins={state.stats.coins}
                ownedIds={state.ownedDecorations}
                placedIds={state.placedDecorations}
                onBuyDecoration={handleBuyDecoration}
                onTogglePlaceDecoration={handleTogglePlaceDecoration}
                onGoHome={() => handleSelectPage('room')}
              />
            )}

            {activePage === 'learn' && (
              <LearningPanel
                rewardedVideos={state.rewardedVideos}
                onClaimVideoCoins={handleClaimVideoCoins}
                onGoHome={() => handleSelectPage('room')}
                onVideoPlaybackChange={handleVideoPlaybackChange}
              />
            )}

            {activePage === 'settings' && (
              <SettingsPanel
                characterName={state.character.name}
                look={effectiveLook}
                stats={state.stats}
                audioPrefs={state.audio}
                onEditCharacter={() => {
                  playSfx('pop', state.audio);
                  setEditingCharacter(true);
                  narrate('creator_welcome');
                }}
                onUpdateAudio={handleUpdateAudio}
                onReplayNarration={() => {
                  const cur = getCurrentNarration();
                  void speakNarration(
                    cur.lineId,
                    { ...state.audio, narration: true },
                    cur.text,
                    { forceReplay: true }
                  );
                }}
                onResetGame={handleResetGame}
                onGoHome={() => handleSelectPage('room')}
              />
            )}

            <div className="page-bottom-narrator">
              <NarratorBar
                audioPrefs={state.audio}
                onToggleMute={() => handleUpdateAudio({ narration: !state.audio.narration })}
                onEnableNarration={() => handleUpdateAudio({ narration: true })}
              />
            </div>
          </main>
        )}
      </div>

      {/* Character Creator Modal */}
      {editingCharacter && (
        <CharacterCreatorModal
          initialName={state.character.name}
          initialLook={effectiveLook}
          isFirstTime={!state.character.created}
          onSave={handleSaveCharacter}
          onCancel={state.character.created ? () => setEditingCharacter(false) : undefined}
        />
      )}
    </div>
  );
}
