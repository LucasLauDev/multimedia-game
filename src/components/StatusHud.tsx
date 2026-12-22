import { assetUrl } from '../utils/assetUrl';
import { BODY_STATES, type BodyStateId } from '../game/rig';
import { getFullnessZone } from '../data/gameWorld';
import { type GameStats } from '../systems/storage';

interface StatusHudProps {
  characterName: string;
  bodyState: BodyStateId;
  stats: GameStats;
  onOpenCharacterSettings: () => void;
}

function MinecraftHeartIcon({ fill }: { fill: 'full' | 'half' | 'empty' }) {
  return (
    <svg viewBox="0 0 18 18" className="mc-unit-svg" aria-hidden="true">
      <path
        d="M9 15.6L2.7 9.5C1.1 7.9 1.1 5.2 2.7 3.7C4.2 2.2 6.7 2.2 8.2 3.7L9 4.5L9.8 3.7C11.3 2.2 13.8 2.2 15.3 3.7C16.9 5.2 16.9 7.9 15.3 9.5L9 15.6Z"
        fill="#240b15"
        stroke="#18060d"
        strokeWidth="1.5"
      />
      {fill === 'full' && (
        <path
          d="M9 14.3L3.6 9C2.4 7.8 2.4 5.8 3.6 4.6C4.8 3.4 6.7 3.4 7.9 4.6L9 5.7L10.1 4.6C11.3 3.4 13.2 3.4 14.4 4.6C15.6 5.8 15.6 7.8 14.4 9L9 14.3Z"
          fill="#ef4444"
        />
      )}
      {fill === 'half' && (
        <path
          d="M9 14.3L3.6 9C2.4 7.8 2.4 5.8 3.6 4.6C4.8 3.4 6.7 3.4 7.9 4.6L9 5.7V14.3Z"
          fill="#ef4444"
        />
      )}
      {fill !== 'empty' && <circle cx="5.4" cy="5.8" r="1.15" fill="#fecaca" />}
    </svg>
  );
}

function MinecraftDrumstickIcon({ fill, tint }: { fill: 'full' | 'half' | 'empty'; tint: string }) {
  return (
    <svg viewBox="0 0 18 18" className="mc-unit-svg" aria-hidden="true">
      {/* Bone */}
      <path
        d="M3.2 14.8L7.8 10.2"
        stroke={fill === 'empty' ? '#475569' : '#fef3c7'}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="2.7" cy="14.1" r="1.5" fill={fill === 'empty' ? '#475569' : '#fffbeb'} />
      <circle cx="3.9" cy="15.3" r="1.5" fill={fill === 'empty' ? '#475569' : '#fffbeb'} />
      {/* Meat */}
      <ellipse
        cx="11.4"
        cy="6.6"
        rx="4.8"
        ry="3.9"
        transform="rotate(-42 11.4 6.6)"
        fill={fill === 'empty' ? '#1e293b' : tint}
        stroke="#0f172a"
        strokeWidth="1.5"
      />
      {fill === 'half' && (
        <circle cx="13.2" cy="4.9" r="2.2" fill="#1e293b" />
      )}
      {fill === 'full' && <circle cx="10.4" cy="5.4" r="1.05" fill="#fde68a" opacity="0.85" />}
    </svg>
  );
}

export function StatusHud({ characterName, bodyState, stats, onOpenCharacterSettings }: StatusHudProps) {
  const bodyObj = BODY_STATES.find((b) => b.id === bodyState) ?? BODY_STATES[0];
  const zoneInfo = getFullnessZone(stats.fullness);

  const renderUnits = (pct: number) => {
    const out: ('full' | 'half' | 'empty')[] = [];
    for (let i = 0; i < 10; i++) {
      const low = i * 10;
      const mid = low + 5;
      if (pct >= low + 8) out.push('full');
      else if (pct >= mid - 1) out.push('half');
      else out.push('empty');
    }
    return out;
  };

  const heartUnits = renderUnits(stats.hearts);
  const fullnessUnits = renderUnits(stats.fullness);
  const drumstickColor = zoneInfo.zone === 'healthy' ? '#22c55e' : '#ef4444';

  const heartsLow = stats.hearts < 60;
  const bodyFriendlyLabel = heartsLow
    ? 'Unhealthy'
    : bodyState === 'healthy'
      ? 'Healthy Fit'
      : bodyState === 'medium'
        ? 'Chubby / Medium'
        : 'Obesity Alert';
  const pillColor = heartsLow ? '#ef4444' : bodyObj.color;

  return (
    <header className="game-hud" aria-label="Character Status Bar">
      <div className="hud-primary-row">
        {/* Identity & Body Wellness */}
        <button
          type="button"
          className="hud-hero-chip"
          onClick={onOpenCharacterSettings}
          title="Click to customize character"
        >
          <img src={assetUrl('/game-assets/icons/badge-logo.png')} alt="" className="hud-logo-img" />
          <div className="hud-hero-meta">
            <span className="hud-hero-name">{characterName || 'Hero'}</span>
            <span
              className={`hud-body-pill body-${heartsLow ? 'unhealthy' : bodyState}`}
              style={{ '--b-col': pillColor } as React.CSSProperties}
              title={
                heartsLow
                  ? 'Hearts are below 60, so your hero looks unhealthy until hearts recover.'
                  : 'Body wellness from your current weight score: Healthy Fit, Chubby / Medium, or Obesity Alert'
              }
            >
              {bodyFriendlyLabel}
            </span>
          </div>
        </button>

        {/* Minecraft Hearts Bar */}
        <div className="hud-stat-box" title="Hearts drop from unhealthy treats, overeating, or exercising without enough energy!">
          <div className="hud-stat-top">
            <span className="hud-stat-title">❤️ Hearts</span>
            <span className="hud-stat-num">{Math.round(stats.hearts)}/100</span>
          </div>
          <div className="mc-icons-row">
            {heartUnits.map((u, idx) => (
              <MinecraftHeartIcon key={idx} fill={u} />
            ))}
          </div>
        </div>

        {/* Minecraft Fullness / Hunger Bar (Red -> Green -> Red) */}
        <div
          className={`hud-stat-box fullness-box zone-${zoneInfo.zone}`}
          title={zoneInfo.advice}
        >
          <div className="hud-stat-top">
            <span className="hud-stat-title">🍗 Fullness</span>
            <span className={`zone-tag zone-${zoneInfo.zone}`}>
              {zoneInfo.shortLabel} ({Math.round(stats.fullness)}%)
            </span>
          </div>
          <div className="mc-icons-row">
            {fullnessUnits.map((u, idx) => (
              <MinecraftDrumstickIcon key={idx} fill={u} tint={drumstickColor} />
            ))}
          </div>
          {/* Red -> Green -> Red Spectrum Track */}
          <div className="rgr-spectrum" aria-label="Red to Green to Red Fullness Zone Gauge">
            <div className="rgr-seg rgr-red-left">Hungry</div>
            <div className="rgr-seg rgr-green-mid">Healthy Zone</div>
            <div className="rgr-seg rgr-red-right">Overfull</div>
            <div className="rgr-marker" style={{ left: `${Math.max(2, Math.min(98, stats.fullness))}%` }} />
          </div>
        </div>
      </div>

      <div className="hud-right-group">
        <div className="hud-stamina-pill" title="Exercise stamina — rest if low so you don't over-exercise and lose Hearts!">
          <div className="stamina-head">
            <span>⚡ Energy</span>
            <strong>{Math.round(stats.stamina)}%</strong>
          </div>
          <div className="stamina-bar">
            <div
              className={`stamina-fill ${stats.stamina <= 20 ? 'low' : ''}`}
              style={{ width: `${stats.stamina}%` }}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
