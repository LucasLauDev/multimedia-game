import { assetUrl } from '../utils/assetUrl';
import { FOOD_CATEGORIES, type AttributeModifier, type FoodItem } from '../data/gameAssets';

interface MinecraftTooltipProps {
  food: FoodItem | null;
  x: number;
  y: number;
}

const MC_COLOR_MAP: Record<AttributeModifier['color'], string> = {
  green: '#55FF55',
  blue: '#7C9BFF',
  aqua: '#55FFFF',
  gold: '#FFAA00',
  red: '#FF5555',
  gray: '#AAAAAA',
  purple: '#FF55FF',
};

const RARITY_COLOR_MAP: Record<FoodItem['rarity'], { color: string; label: string }> = {
  super: { color: '#55FFFF', label: 'Super Healthy' },
  healthy: { color: '#55FF55', label: 'Healthy Choice' },
  balanced: { color: '#FFFF55', label: 'Balanced Fuel' },
  treat: { color: '#FF5555', label: 'Occasional Treat' },
};

export function MinecraftTooltip({ food, x, y }: MinecraftTooltipProps) {
  if (!food) return null;

  const tooltipW = 278;
  const tooltipH = 220;
  const pad = 16;

  const left =
    typeof window !== 'undefined' && x + tooltipW + pad > window.innerWidth
      ? Math.max(10, x - tooltipW - 14)
      : x + 16;

  const top =
    typeof window !== 'undefined' && y + tooltipH + pad > window.innerHeight
      ? Math.max(10, window.innerHeight - tooltipH - 12)
      : Math.max(10, y - 12);

  const rarity = RARITY_COLOR_MAP[food.rarity];
  const category = FOOD_CATEGORIES.find((c) => c.id === food.category);

  return (
    <div
      className="mc-tooltip"
      style={{ left: `${left}px`, top: `${top}px` }}
      role="tooltip"
    >
      <div className="mc-tooltip-inner">
        <div className="mc-tooltip-header">
          <img src={assetUrl(food.image)} alt="" className="mc-tooltip-icon" />
          <div>
            <div className="mc-tooltip-title" style={{ color: rarity.color }}>
              {food.name}
            </div>
            <div className="mc-tooltip-sub">
              {category?.label ?? food.category} • {rarity.label}
            </div>
          </div>
        </div>

        <p className="mc-tooltip-desc">{food.description}</p>

        <div className="mc-tooltip-section-label">When Eaten:</div>
        <ul className="mc-tooltip-modifiers">
          {food.modifiers.map((mod, idx) => (
            <li
              key={`${mod.label}-${idx}`}
              className="mc-tooltip-mod-row"
              style={{ color: MC_COLOR_MAP[mod.color] }}
            >
              <span className="mc-mod-val">{mod.value}</span>
              <span className="mc-mod-label">{mod.label}</span>
            </li>
          ))}
        </ul>

        <div className="mc-tooltip-footer">Click to feed character</div>
      </div>
    </div>
  );
}
