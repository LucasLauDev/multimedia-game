import { useMemo, useState } from 'react';
import {
  ACC_OPTS,
  HAIR_COLOR_OPTS,
  HAIR_OPTS,
  OUTFIT_OPTS,
  SHOE_OPTS,
  SKIN_TONE_OPTS,
  remapLook,
  type ColorSwatchOpt,
  type Gender,
  type Look,
  type Opt,
} from '../game/rig';
import { assetUrl } from '../utils/assetUrl';
import { KID_NAME_SUGGESTIONS } from '../data/gameWorld';
import { KidsRoomStage } from './KidsRoomStage';

interface CharacterCreatorModalProps {
  initialName: string;
  initialLook: Look;
  isFirstTime: boolean;
  onSave: (name: string, look: Look) => void;
  onCancel?: () => void;
}

type CreatorTab = 'style' | 'outfit' | 'extras';

function SwatchPicker({
  title,
  swatches,
  value,
  onPick,
}: {
  title: string;
  swatches: ColorSwatchOpt[];
  value: string | undefined;
  onPick: (id: string) => void;
}) {
  return (
    <div className="creator-group">
      <div className="creator-group-label">{title}</div>
      <div className="swatch-row">
        {swatches.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`color-swatch-btn ${value === s.id ? 'active' : ''}`}
            onClick={() => onPick(s.id)}
            title={s.label}
          >
            <span className="swatch-dot" style={{ backgroundColor: s.hex }} />
            <span className="swatch-name">{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ComponentGrid({
  title,
  options,
  value,
  allowNone,
  onPick,
}: {
  title: string;
  options: Opt[];
  value: string | null;
  allowNone?: boolean;
  onPick: (id: string | null) => void;
}) {
  return (
    <div className="creator-group">
      <div className="creator-group-label">{title}</div>
      <div className="creator-opt-grid">
        {allowNone && (
          <button
            type="button"
            className={`creator-opt-card ${value === null ? 'active' : ''}`}
            onClick={() => onPick(null)}
          >
            <span className="opt-emoji">🚫</span>
            <span>None</span>
          </button>
        )}
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`creator-opt-card ${value === o.id ? 'active' : ''}`}
            onClick={() => onPick(allowNone && value === o.id ? null : o.id)}
          >
            <span className="opt-emoji">{o.icon}</span>
            <span>{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function CharacterCreatorModal({
  initialName,
  initialLook,
  isFirstTime,
  onSave,
  onCancel,
}: CharacterCreatorModalProps) {
  const [name, setName] = useState(initialName || KID_NAME_SUGGESTIONS[initialLook.gender][0]);
  // Note: look.expr is strictly system-managed based on the hero's condition, never user-selectable.
  const systemExpr = initialLook.expr || 'happy';
  const [look, setLook] = useState<Look>({
    ...initialLook,
    expr: systemExpr,
    skinTone: initialLook.skinTone ?? (initialLook.gender === 'female' ? 'fair' : 'peach'),
    hairColor: initialLook.hairColor ?? (initialLook.gender === 'female' ? 'chestnut' : 'espresso'),
  });
  const [tab, setTab] = useState<CreatorTab>('style');
  const [nameError, setNameError] = useState('');

  const switchGender = (g: Gender) => {
    if (g === look.gender) return;
    const next = remapLook(look, g);
    next.skinTone = look.skinTone;
    next.hairColor = look.hairColor;
    next.expr = systemExpr;
    setLook(next);
    if (KID_NAME_SUGGESTIONS[look.gender].includes(name.trim())) {
      setName(KID_NAME_SUGGESTIONS[g][0]);
    }
  };

  const randomizeCharacter = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const g: Gender = Math.random() > 0.5 ? 'male' : 'female';
    setLook({
      gender: g,
      body: look.body,
      skinTone: pick(SKIN_TONE_OPTS).id,
      hair: pick(HAIR_OPTS[g]).id,
      hairColor: pick(HAIR_COLOR_OPTS).id,
      outfit: pick(OUTFIT_OPTS[g]).id,
      shoe: pick(SHOE_OPTS[g]).id,
      acc: Math.random() > 0.25 ? pick(ACC_OPTS[g]).id : null,
      expr: systemExpr,
    });
    if (!initialName) {
      setName(pick(KID_NAME_SUGGESTIONS[g]));
    }
  };

  const studioProps = useMemo(
    () => ({
      mode: 'studio' as const,
      characterName: name,
      look: { ...look, expr: systemExpr },
      exercise: 'standing' as const,
      placedDecorations: [],
    }),
    [name, look, systemExpr]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) {
      setNameError('Please give your hero a fun name!');
      return;
    }
    onSave(cleaned, { ...look, expr: systemExpr });
  };

  return (
    <div className="creator-backdrop" role="dialog" aria-modal="true" aria-label="Character Creator">
      <form className="creator-shell" onSubmit={handleSubmit}>
        <div className="creator-shell-body">
          <div className="creator-top-banner">
          <div className="creator-brand">
            <img src={assetUrl('/game-assets/icons/badge-logo.png')} alt="" />
            <div>
              <h1>{isFirstTime ? 'Create Your Healthy Hero!' : 'Customize Your Hero'}</h1>
              <p>Pick your name, skin tone, hairstyle, outfit, shoes, and fun accessories!</p>
            </div>
          </div>
          <button type="button" className="surprise-btn" onClick={randomizeCharacter}>
            🎲 Surprise Look!
          </button>
        </div>

        <div className="creator-columns">
          {/* Left: Live Character Stage + Name + Gender */}
          <div className="creator-preview-col">
            <div className="creator-stage-frame">
              <KidsRoomStage sceneProps={studioProps} />
            </div>

            <div className="creator-identity-card">
              <div className="gender-segmented" role="group" aria-label="Choose Boy or Girl">
                <button
                  type="button"
                  className={`seg-btn boy ${look.gender === 'male' ? 'active' : ''}`}
                  onClick={() => switchGender('male')}
                >
                  👦 Boy
                </button>
                <button
                  type="button"
                  className={`seg-btn girl ${look.gender === 'female' ? 'active' : ''}`}
                  onClick={() => switchGender('female')}
                >
                  👧 Girl
                </button>
              </div>

              <label className="name-field-label" htmlFor="hero-name-input">
                Hero Name
              </label>
              <div className="name-input-row">
                <input
                  id="hero-name-input"
                  type="text"
                  maxLength={18}
                  value={name}
                  placeholder="Enter your name..."
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError('');
                  }}
                />
              </div>
              {nameError && <div className="field-error">{nameError}</div>}

              <div className="quick-names-row">
                <span className="quick-label">Quick pick:</span>
                {KID_NAME_SUGGESTIONS[look.gender].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`name-chip ${name === n ? 'active' : ''}`}
                    onClick={() => {
                      setName(n);
                      setNameError('');
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Tabbed Component Customizer (No manual expression picker) */}
          <div className="creator-options-col">
            <div className="creator-tabs">
              <button
                type="button"
                className={`creator-tab ${tab === 'style' ? 'active' : ''}`}
                onClick={() => setTab('style')}
              >
                💇 Skin & Hair
              </button>
              <button
                type="button"
                className={`creator-tab ${tab === 'outfit' ? 'active' : ''}`}
                onClick={() => setTab('outfit')}
              >
                👕 Outfit & Shoes
              </button>
              <button
                type="button"
                className={`creator-tab ${tab === 'extras' ? 'active' : ''}`}
                onClick={() => setTab('extras')}
              >
                🧢 Accessories
              </button>
            </div>

            <div className="creator-scroll-body">
              {tab === 'style' && (
                <>
                  <SwatchPicker
                    title="Skin Tone"
                    swatches={SKIN_TONE_OPTS}
                    value={look.skinTone}
                    onPick={(skinTone) => setLook((l) => ({ ...l, skinTone }))}
                  />
                  <ComponentGrid
                    title="Hairstyle"
                    options={HAIR_OPTS[look.gender]}
                    value={look.hair}
                    onPick={(hair) => hair && setLook((l) => ({ ...l, hair }))}
                  />
                  <SwatchPicker
                    title="Hair Color"
                    swatches={HAIR_COLOR_OPTS}
                    value={look.hairColor}
                    onPick={(hairColor) => setLook((l) => ({ ...l, hairColor }))}
                  />
                </>
              )}

              {tab === 'outfit' && (
                <>
                  <ComponentGrid
                    title="Clothes / Outfit"
                    options={OUTFIT_OPTS[look.gender]}
                    value={look.outfit}
                    onPick={(outfit) => outfit && setLook((l) => ({ ...l, outfit }))}
                  />
                  <ComponentGrid
                    title="Shoes"
                    options={SHOE_OPTS[look.gender]}
                    value={look.shoe}
                    onPick={(shoe) => shoe && setLook((l) => ({ ...l, shoe }))}
                  />
                </>
              )}

              {tab === 'extras' && (
                <ComponentGrid
                  title="Fun Accessories (tap again or pick None to remove)"
                  options={ACC_OPTS[look.gender]}
                  value={look.acc}
                  allowNone
                  onPick={(acc) => setLook((l) => ({ ...l, acc }))}
                />
              )}
            </div>

            <div className="creator-footer-actions">
              {!isFirstTime && onCancel && (
                <button type="button" className="btn-secondary" onClick={onCancel}>
                  Cancel
                </button>
              )}
              <button type="submit" className="btn-primary-big">
                {isFirstTime ? '🌟 Start Playing in My Room!' : '💾 Save Hero Changes'}
              </button>
            </div>
          </div>
        </div>
        </div>
      </form>
    </div>
  );
}
