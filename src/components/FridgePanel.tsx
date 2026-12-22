import { useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import { FOOD_CATEGORIES, FOODS, type FoodCategoryId, type FoodItem } from '../data/gameAssets';
import {
  classifyFoodOnPyramid,
  evaluateMealDish,
  getFullnessZone,
  type MealEvaluation,
} from '../data/gameWorld';
import { MinecraftTooltip } from './MinecraftTooltip';

interface FridgePanelProps {
  currentFullness: number;
  onEatDish: (foods: FoodItem[], evaluation: MealEvaluation) => void;
  onAddFoodSfx: () => void;
  onGoHome: () => void;
}

const MAX_DISH_ITEMS = 5;
const MIN_DISH_ITEMS = 2;

export function FridgePanel({
  currentFullness,
  onEatDish,
  onAddFoodSfx,
  onGoHome,
}: FridgePanelProps) {
  const [activeCat, setActiveCat] = useState<FoodCategoryId>('vegetables');
  const [dish, setDish] = useState<FoodItem[]>([]);
  const [pyramidZoom, setPyramidZoom] = useState(false);
  const [lastReport, setLastReport] = useState<{ foods: FoodItem[]; evalResult: MealEvaluation } | null>(null);
  const [hovered, setHovered] = useState<{ food: FoodItem; x: number; y: number } | null>(null);

  const visibleFoods = useMemo(() => FOODS.filter((f) => f.category === activeCat), [activeCat]);

  const dishTierCounts = useMemo(() => {
    const counts = { grains: 0, produce: 0, dairy: 0, protein: 0, sugars: 0 };
    for (const f of dish) counts[classifyFoodOnPyramid(f)] += 1;
    return counts;
  }, [dish]);

  const previewEval = useMemo(
    () => (dish.length >= MIN_DISH_ITEMS ? evaluateMealDish(dish, currentFullness) : null),
    [dish, currentFullness]
  );

  const addToDish = (food: FoodItem) => {
    if (dish.length >= MAX_DISH_ITEMS) return;
    onAddFoodSfx();
    setDish((prev) => [...prev, food]);
  };

  const removeFromDish = (index: number) => {
    onAddFoodSfx();
    setDish((prev) => prev.filter((_, i) => i !== index));
  };

  const handleEatTogether = () => {
    if (dish.length < MIN_DISH_ITEMS) return;
    const evaluation = evaluateMealDish(dish, currentFullness);
    const eatenFoods = [...dish];
    setDish([]);
    setLastReport({ foods: eatenFoods, evalResult: evaluation });
    onEatDish(eatenFoods, evaluation);
  };

  const zoneInfo = getFullnessZone(currentFullness);

  return (
    <section className="feature-page fridge-page">
      <div className="page-header-card teal-theme">
        <div className="page-header-title">
          <img src={assetUrl('/game-assets/icons/icon-fridge.png')} alt="" className="page-header-icon" />
          <div>
            <h2>🧊 My Healthy Refrigerator</h2>
            <p>Pick 2 to 5 tasty foods onto your Meal Dish, check the Food Pyramid, and eat together!</p>
          </div>
        </div>
        <button type="button" className="candy-btn back-room-btn" onClick={onGoHome}>
          🏠 Back to My Room
        </button>
      </div>

      <div className="fridge-page-grid">
        {/* Left Column: Food Pyramid Poster + Visual Meal Dish Plate */}
        <div className="fridge-left-col">
          <div className="kids-card pyramid-poster-card">
            <div className="card-heading-row">
              <h3>📐 Food Pyramid Guide</h3>
              <button type="button" className="mini-candy-btn" onClick={() => setPyramidZoom(true)}>
                🔍 Big View
              </button>
            </div>
            <button
              type="button"
              className="pyramid-big-preview"
              onClick={() => setPyramidZoom(true)}
              title="Tap to zoom Food Pyramid"
            >
              <img src={assetUrl('/game-assets/references/Food_pyramid.jpeg')} alt="Food Pyramid Chart for Kids" />
            </button>
            <div className="pyramid-live-badges">
              <span className={`p-chip ${dishTierCounts.produce > 0 ? 'lit-green' : ''}`}>
                🥦 Fruits & Veggies: {dishTierCounts.produce}
              </span>
              <span className={`p-chip ${dishTierCounts.grains > 0 ? 'lit-amber' : ''}`}>
                🌾 Grains: {dishTierCounts.grains}
              </span>
              <span className={`p-chip ${dishTierCounts.protein > 0 ? 'lit-orange' : ''}`}>
                🍗 Protein: {dishTierCounts.protein}
              </span>
              <span className={`p-chip ${dishTierCounts.dairy > 0 ? 'lit-blue' : ''}`}>
                🥛 Dairy/Water: {dishTierCounts.dairy}
              </span>
              <span className={`p-chip ${dishTierCounts.sugars > 0 ? 'lit-red' : ''}`}>
                🍭 Sugars: {dishTierCounts.sugars}
              </span>
            </div>
          </div>

          <div className="kids-card meal-dish-card">
            <div className="card-heading-row">
              <div>
                <h3>🍽️ My Meal Dish ({dish.length}/{MAX_DISH_ITEMS})</h3>
                <span className="dish-sub">
                  {currentFullness > 75
                    ? '⚠️ Tummy is in the Red Overfull Zone! Exercise soon!'
                    : `Tummy Fullness: ${Math.round(currentFullness)}% (${zoneInfo.shortLabel})`}
                </span>
              </div>
              {dish.length > 0 && (
                <button type="button" className="clear-dish-btn" onClick={() => setDish([])}>
                  🗑️ Clear
                </button>
              )}
            </div>

            <div className="visual-plate-ring">
              <div className="dish-plate-slots">
                {Array.from({ length: MAX_DISH_ITEMS }).map((_, idx) => {
                  const item = dish[idx];
                  return item ? (
                    <button
                      key={`${item.id}-${idx}`}
                      type="button"
                      className={`dish-slot filled rarity-${item.rarity}`}
                      onClick={() => removeFromDish(idx)}
                      title={`Tap to remove ${item.name}`}
                    >
                      <img src={assetUrl(item.image)} alt={item.name} />
                      <span className="slot-remove">✕</span>
                      <span className="slot-caption">{item.name}</span>
                    </button>
                  ) : (
                    <div key={idx} className="dish-slot empty">
                      <span>+</span>
                      <small>Spot {idx + 1}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              className={`candy-btn eat-together-btn ${dish.length >= MIN_DISH_ITEMS ? 'green' : 'disabled'}`}
              disabled={dish.length < MIN_DISH_ITEMS}
              onClick={handleEatTogether}
            >
              {dish.length < MIN_DISH_ITEMS
                ? `🍽️ Add ${MIN_DISH_ITEMS - dish.length} more food${MIN_DISH_ITEMS - dish.length > 1 ? 's' : ''} to eat together!`
                : `🍴 Eat Meal Together & Rate Diet! (${previewEval ? `${previewEval.totalCalories} kcal` : ''})`}
            </button>
          </div>
        </div>

        {/* Right Column: Open Refrigerator Shelves */}
        <div className="kids-card fridge-shelves-card">
          <div className="fridge-cat-tabs">
            {FOOD_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`fridge-cat-btn ${activeCat === cat.id ? 'active' : ''}`}
                style={{ '--cat-col': cat.accent } as React.CSSProperties}
                onClick={() => setActiveCat(cat.id)}
              >
                <span className="cat-big-emoji">{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          <div className="fridge-shelf-grid">
            {visibleFoods.map((food) => {
              const dishFull = dish.length >= MAX_DISH_ITEMS;
              const countInDish = dish.filter((d) => d.id === food.id).length;
              return (
                <button
                  key={food.id}
                  type="button"
                  disabled={dishFull}
                  className={`fridge-food-btn rarity-${food.rarity}`}
                  onClick={() => addToDish(food)}
                  onMouseEnter={(e) => setHovered({ food, x: e.clientX, y: e.clientY })}
                  onMouseMove={(e) => setHovered({ food, x: e.clientX, y: e.clientY })}
                  onMouseLeave={() => setHovered(null)}
                >
                  {countInDish > 0 && <span className="in-dish-count">×{countInDish}</span>}
                  <img src={assetUrl(food.image)} alt={food.name} />
                  <div className="fridge-food-info">
                    <span className="fridge-food-title">{food.name}</span>
                    <span className={`fridge-food-tag tag-${food.rarity}`}>
                      {food.rarity === 'treat'
                        ? '🍭 Sugar Treat'
                        : food.rarity === 'super'
                        ? '🌟 Super Food'
                        : '✅ Healthy Fuel'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <MinecraftTooltip food={hovered?.food ?? null} x={hovered?.x ?? 0} y={hovered?.y ?? 0} />

      {/* Enlarged Food Pyramid Lightbox */}
      {pyramidZoom && (
        <div className="overlay-modal" onClick={() => setPyramidZoom(false)}>
          <div className="pyramid-lightbox" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-top">
              <h3>📐 Kids Food Pyramid Guide</h3>
              <button type="button" className="close-pill" onClick={() => setPyramidZoom(false)}>
                ✕ Close
              </button>
            </div>
            <div className="pyramid-lightbox-body">
              <img src={assetUrl('/game-assets/references/Food_pyramid.jpeg')} alt="Food Pyramid Chart" />
              <p className="lightbox-tip">
                Eat MORE from the bottom green & yellow rows (Fruits, Vegetables, Whole Grains), moderate Protein &
                Dairy, and the LEAST from the pink Sugars top!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Diet Rating Report Card Modal */}
      {lastReport && (
        <div className="overlay-modal" onClick={() => setLastReport(null)}>
          <div className="diet-report-card" onClick={(e) => e.stopPropagation()}>
            <div className="diet-report-body">
              <div className={`grade-medal grade-${lastReport.evalResult.grade}`}>
                <span>Grade {lastReport.evalResult.grade}</span>
              </div>
              <h3>{lastReport.evalResult.title}</h3>
              <div className="stars-row" aria-label={`${lastReport.evalResult.stars} out of 5 stars`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <span key={i} className={i < lastReport.evalResult.stars ? 'star-lit' : 'star-dim'}>
                    ★
                  </span>
                ))}
              </div>
              <p className="report-summary">{lastReport.evalResult.summary}</p>

              <div className="eaten-plate-strip">
                {lastReport.foods.map((f, idx) => (
                  <div key={`${f.id}-${idx}`} className="eaten-mini">
                    <img src={assetUrl(f.image)} alt={f.name} />
                    <span>{f.name}</span>
                  </div>
                ))}
              </div>

              <div className="report-deltas-grid">
                <div className={`delta-pill ${lastReport.evalResult.heartDelta >= 0 ? 'pos' : 'neg'}`}>
                  <span>Hearts</span>
                  <strong>
                    {lastReport.evalResult.heartDelta >= 0 ? '+' : ''}
                    {lastReport.evalResult.heartDelta} ❤️
                  </strong>
                </div>
                <div className={`delta-pill ${lastReport.evalResult.newZone === 'healthy' ? 'pos' : 'neg'}`}>
                  <span>Fullness</span>
                  <strong>
                    +{lastReport.evalResult.fullnessDelta}% ({lastReport.evalResult.newFullness}%)
                  </strong>
                </div>
                <div className="delta-pill coin">
                  <span>Coins</span>
                  <strong>+{lastReport.evalResult.coinsEarned} 🪙</strong>
                </div>
              </div>

              <ul className="report-highlights">
                {lastReport.evalResult.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>

              <div className="report-modal-btns">
                <button type="button" className="candy-btn blue" onClick={() => setLastReport(null)}>
                  🍽️ Make Another Dish
                </button>
                <button
                  type="button"
                  className="candy-btn green"
                  onClick={() => {
                    setLastReport(null);
                    onGoHome();
                  }}
                >
                  🏠 Back to My Room
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
