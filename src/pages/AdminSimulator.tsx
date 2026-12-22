import { useEffect, useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import { FOOD_CATEGORIES, FOODS, type FoodCategoryId, type FoodItem } from '../data/gameAssets';
import {
  ACC_OPTS,
  BODY_STATES,
  EXERCISES,
  EXPRESSIONS,
  HAIR_OPTS,
  OUTFIT_OPTS,
  SHOE_OPTS,
  defaultLook,
  remapLook,
  type BodyStateId,
  type ExerciseId,
  type Gender,
  type Look,
  type Opt,
} from '../game/rig';
import { PhaserStage } from '../components/PhaserStage';
import { MinecraftTooltip } from '../components/MinecraftTooltip';

interface SimStats {
  health: number;
  energy: number;
  hydration: number;
  weightScore: number;
  caloriesToday: number;
  caloriesBurned: number;
}
const INITIAL_STATS: SimStats = { health: 82, energy: 85, hydration: 78, weightScore: 24, caloriesToday: 0, caloriesBurned: 0 };

const bodyFromScore = (s: number): BodyStateId => (s >= 70 ? 'obesity' : s >= 40 ? 'medium' : 'healthy');
const scoreFromBody = (b: BodyStateId) => (b === 'obesity' ? 82 : b === 'medium' ? 54 : 24);
const gifUrl = (g: Gender, b: BodyStateId, e: ExerciseId) => assetUrl(`/game-assets/exercises/${g}/${b}/${e}.gif`);

function OptionGrid(props: { title: string; items: Opt[]; value: string | null; cols?: number; onPick: (id: string) => void }) {
  return (
    <div className="wardrobe-section">
      <div className="panel-title">
        <h3>{props.title}</h3>
        <span className="count-pill">{props.items.length} options</span>
      </div>
      <div className="mini-grid" style={{ gridTemplateColumns: `repeat(${props.cols ?? 4}, 1fr)` }}>
        {props.items.map((it) => (
          <button key={it.id} type="button" className={`mini-asset-btn ${props.value === it.id ? 'selected' : ''}`} onClick={() => props.onPick(it.id)}>
            <span className="opt-icon">{it.icon}</span>
            <span>{it.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function AdminSimulator() {
  const [gender, setGender] = useState<Gender>('male');
  const [look, setLook] = useState<Look>(defaultLook('male'));
  const [exercise, setExercise] = useState<ExerciseId>('standing');
  const [rightTab, setRightTab] = useState<'foods' | 'wardrobe'>('foods');
  const [activeFoodCat, setActiveFoodCat] = useState<FoodCategoryId>('grains');
  const [stats, setStats] = useState<SimStats>(INITIAL_STATS);
  const [feedEvent, setFeedEvent] = useState<{ food: FoodItem; seq: number } | null>(null);
  const [log, setLog] = useState('Hover any food for Minecraft-style Attribute Modifiers. Click to feed!');
  const [hovered, setHovered] = useState<{ food: FoodItem; x: number; y: number } | null>(null);

  // Components keep their selection when switching gender (identical option lists => same counts)
  const switchGender = (g: Gender) => {
    setGender(g);
    setLook((l) => remapLook(l, g));
    setExercise('standing');
  };

  // Changing any component returns the character to FRONT view (standing)
  const patch = (p: Partial<Look>, msg: string) => {
    setLook((l) => ({ ...l, ...p }));
    setExercise('standing');
    setLog(msg);
  };

  const simState = useMemo(() => ({ look, exercise }), [look, exercise]);

  useEffect(() => {
    const opt = EXERCISES.find((e) => e.id === exercise);
    if (!opt || opt.kcalPerSec === 0) return;
    const timer = window.setInterval(() => {
      setStats((prev) => {
        const burn = opt.kcalPerSec * 0.5;
        const w = Math.max(10, prev.weightScore - burn * 0.14);
        const nb = bodyFromScore(w);
        setLook((l) => (l.body !== nb ? { ...l, body: nb } : l));
        return {
          ...prev,
          caloriesBurned: Math.round((prev.caloriesBurned + burn) * 10) / 10,
          weightScore: w,
          energy: Math.max(5, prev.energy - opt.energyDrainPerSec * 0.35),
          health: Math.min(100, prev.health + 0.35),
          hydration: Math.max(10, prev.hydration - 0.4),
        };
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [exercise]);

  const feed = (food: FoodItem) => {
    setFeedEvent((p) => ({ food, seq: (p?.seq ?? 0) + 1 }));
    setStats((prev) => {
      const w = Math.max(10, Math.min(100, prev.weightScore + food.effects.weightDelta));
      const nb = bodyFromScore(w);
      setLook((l) => ({ ...l, body: nb, expr: food.effects.health >= 10 ? 'excited' : food.effects.health < 0 ? 'tired' : 'happy' }));
      return {
        health: Math.max(0, Math.min(100, prev.health + food.effects.health)),
        energy: Math.max(0, Math.min(100, prev.energy + food.effects.energy)),
        hydration: Math.max(0, Math.min(100, prev.hydration + food.effects.hydration)),
        weightScore: w,
        caloriesToday: prev.caloriesToday + food.effects.calories,
        caloriesBurned: prev.caloriesBurned,
      };
    });
    setLog(`Fed ${food.name} (${food.effects.calories} kcal, ${food.effects.health >= 0 ? '+' : ''}${food.effects.health} Health)`);
  };

  const reset = () => {
    setStats(INITIAL_STATS);
    setLook(defaultLook(gender));
    setExercise('standing');
    setLog('Simulator reset.');
  };

  const foods = useMemo(() => FOODS.filter((f) => f.category === activeFoodCat), [activeFoodCat]);
  const activeEx = EXERCISES.find((e) => e.id === exercise) ?? EXERCISES[0];

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div className="brand-block">
          <span className="route-badge">/admin</span>
          <div>
            <h1>Healthy Kids Asset Simulator</h1>
            <p>Phaser 2D • 60 foods • identical Boy / Girl options • animated exercise GIFs</p>
          </div>
        </div>
        <div className="header-controls">
          <div className="gender-toggle" role="group" aria-label="Character gender">
            {(['male', 'female'] as Gender[]).map((g) => (
              <button key={g} type="button" className={`gender-btn ${gender === g ? 'active' : ''} ${g}`} onClick={() => switchGender(g)}>
                {g === 'male' ? 'Boy' : 'Girl'}
              </button>
            ))}
          </div>
          <button type="button" className="reset-btn" onClick={reset}>
            Reset All
          </button>
        </div>
      </header>

      <main className="admin-grid">
        <section className="stage-column">
          <div className="stage-card">
            <PhaserStage state={simState} feedEvent={feedEvent} />
            <div className="stage-status-bar">
              <div className="stage-status-left">
                <span className="status-dot" />
                <span>{log}</span>
              </div>
              <a className="active-gif-chip" href={gifUrl(gender, look.body, exercise)} download={`${gender}-${look.body}-${exercise}.gif`} title="Download this exercise GIF">
                <img src={gifUrl(gender, look.body, exercise)} alt={`${activeEx.label} GIF`} />
                <span>{exercise}.gif ⬇</span>
              </a>
            </div>
          </div>

          <div className="metrics-card">
            {[
              ['Health', stats.health, 'health'],
              ['Energy', stats.energy, 'energy'],
              ['Hydration', stats.hydration, 'hydration'],
            ].map(([label, val, cls]) => (
              <div className="metric-item" key={label as string}>
                <div className="metric-label">
                  <span>{label}</span>
                  <strong>{Math.round(val as number)}%</strong>
                </div>
                <div className="bar-track">
                  <div className={`bar-fill ${cls}`} style={{ width: `${val}%` }} />
                </div>
              </div>
            ))}
            <div className="metric-item">
              <div className="metric-label">
                <span>Calories In / Burned</span>
                <strong>
                  {stats.caloriesToday} / {Math.round(stats.caloriesBurned)} kcal
                </strong>
              </div>
              <div className="bar-track">
                <div className={`bar-fill weight ${look.body}`} style={{ width: `${stats.weightScore}%` }} />
              </div>
            </div>
          </div>

          <div className="controls-row">
            <div className="control-panel">
              <div className="panel-title">
                <h2>Body States</h2>
                <span className="count-pill">{BODY_STATES.length} states</span>
              </div>
              <div className="body-state-grid">
                {BODY_STATES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`sprite-btn body-btn ${look.body === b.id ? 'selected' : ''}`}
                    style={{ '--accent': b.color } as React.CSSProperties}
                    onClick={() => {
                      patch({ body: b.id }, `Body state: ${b.label}`);
                      setStats((s) => ({ ...s, weightScore: scoreFromBody(b.id) }));
                    }}
                  >
                    <img src={gifUrl(gender, b.id, 'standing')} alt={b.label} />
                    <span className="sprite-label">{b.label}</span>
                    <span className="sprite-sub">{b.range}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="control-panel">
              <div className="panel-title">
                <h2>Exercise (animated GIFs)</h2>
                <span className="count-pill">{EXERCISES.length} actions</span>
              </div>
              <div className="exercise-grid">
                {EXERCISES.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    className={`sprite-btn ex-btn ${exercise === ex.id ? 'selected' : ''}`}
                    onClick={() => {
                      setExercise(ex.id);
                      setLog(`${ex.label} — ${ex.description} (${ex.view} view)`);
                    }}
                  >
                    <span className="gif-tag">GIF</span>
                    <img src={gifUrl(gender, look.body, ex.id)} alt={`${ex.label} animated`} className="ex-gif-thumb" />
                    <span className="sprite-label">{ex.label}</span>
                    <span className="sprite-sub">{ex.view === 'front' ? 'front view' : 'side view'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <aside className="inspector-column">
          <div className="inspector-tabs">
            <button type="button" className={`tab-btn ${rightTab === 'foods' ? 'active' : ''}`} onClick={() => setRightTab('foods')}>
              🍎 Foods (60)
            </button>
            <button type="button" className={`tab-btn ${rightTab === 'wardrobe' ? 'active' : ''}`} onClick={() => setRightTab('wardrobe')}>
              👕 Character ({HAIR_OPTS[gender].length + OUTFIT_OPTS[gender].length + SHOE_OPTS[gender].length + ACC_OPTS[gender].length + EXPRESSIONS.length})
            </button>
          </div>

          {rightTab === 'foods' ? (
            <div className="foods-panel">
              <div className="food-cat-pills">
                {FOOD_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`cat-pill ${activeFoodCat === c.id ? 'active' : ''}`}
                    style={{ '--cat-accent': c.accent } as React.CSSProperties}
                    onClick={() => setActiveFoodCat(c.id)}
                  >
                    <span>{c.icon}</span>
                    <span>{c.label}</span>
                    <span className="cat-count">{FOODS.filter((f) => f.category === c.id).length}</span>
                  </button>
                ))}
              </div>
              <div className="food-grid">
                {foods.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    className={`food-card rarity-${food.rarity}`}
                    onClick={() => feed(food)}
                    onMouseEnter={(e) => setHovered({ food, x: e.clientX, y: e.clientY })}
                    onMouseMove={(e) => setHovered({ food, x: e.clientX, y: e.clientY })}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <img src={assetUrl(food.image)} alt={food.name} />
                    <span className="food-name">{food.name}</span>
                  </button>
                ))}
              </div>
              <div className="food-hint-bar">
                💡 Hover for <strong>Attribute Modifiers</strong> • Click to feed
              </div>
            </div>
          ) : (
            <div className="wardrobe-panel">
              <OptionGrid title="Outfits" items={OUTFIT_OPTS[gender]} value={look.outfit} cols={3} onPick={(id) => patch({ outfit: id }, `Outfit: ${id}`)} />
              <OptionGrid title="Hair Styles" items={HAIR_OPTS[gender]} value={look.hair} onPick={(id) => patch({ hair: id }, `Hairstyle: ${id}`)} />
              <OptionGrid title="Expressions" items={EXPRESSIONS} value={look.expr} onPick={(id) => patch({ expr: id }, `Expression: ${id}`)} />
              <OptionGrid title="Shoes" items={SHOE_OPTS[gender]} value={look.shoe} cols={3} onPick={(id) => patch({ shoe: id }, `Shoes: ${id}`)} />
              <OptionGrid
                title="Accessories (click again to remove)"
                items={ACC_OPTS[gender]}
                value={look.acc}
                cols={3}
                onPick={(id) => patch({ acc: look.acc === id ? null : id }, look.acc === id ? 'Accessory removed' : `Accessory: ${id}`)}
              />
            </div>
          )}
        </aside>
      </main>

      <MinecraftTooltip food={hovered?.food ?? null} x={hovered?.x ?? 0} y={hovered?.y ?? 0} />
    </div>
  );
}
