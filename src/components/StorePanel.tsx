import { useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  DECORATION_CATEGORIES,
  ROOM_DECORATIONS,
  type DecorationCategory,
  type RoomDecoration,
} from '../data/gameWorld';
import { clampCoins } from '../systems/storage';

interface StorePanelProps {
  coins: number;
  ownedIds: string[];
  placedIds: string[];
  onBuyDecoration: (item: RoomDecoration) => void;
  onTogglePlaceDecoration: (id: string) => void;
  onGoHome: () => void;
}

export function StorePanel({
  coins,
  ownedIds,
  placedIds,
  onBuyDecoration,
  onTogglePlaceDecoration,
  onGoHome,
}: StorePanelProps) {
  const [cat, setCat] = useState<DecorationCategory | 'all'>('all');
  const safeCoins = clampCoins(coins);
  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);
  const placedSet = useMemo(() => new Set(placedIds), [placedIds]);

  const items = useMemo(
    () => (cat === 'all' ? ROOM_DECORATIONS : ROOM_DECORATIONS.filter((d) => d.category === cat)),
    [cat]
  );

  return (
    <section className="feature-page store-page">
      <div className="page-header-card pink-theme">
        <div className="page-header-title">
          <img src={assetUrl('/game-assets/icons/icon-store.png')} alt="" className="page-header-icon" />
          <div>
            <h2>🛍️ Room Decoration Shop</h2>
            <p>Spend your shiny Coins on colorful rugs, posters, plants, and cuddly room buddies!</p>
          </div>
        </div>
        <div className="page-header-right">
          <div className="store-wallet-badge">
            <span>🪙 {safeCoins}</span>
            <small>My Coins</small>
          </div>
          <button type="button" className="candy-btn back-room-btn" onClick={onGoHome}>
            🏠 View My Room
          </button>
        </div>
      </div>

      <div className="kids-card store-main-card">
        <div className="store-cat-row">
          {DECORATION_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`store-cat-pill ${cat === c.id ? 'active' : ''}`}
              onClick={() => setCat(c.id)}
            >
              <span>{c.icon}</span>
              <span>{c.label}</span>
            </button>
          ))}
        </div>

        <div className="store-page-grid">
          {items.map((item) => {
            const isOwned = ownedSet.has(item.id);
            const isPlaced = placedSet.has(item.id);
            const canAfford = safeCoins >= item.price;

            return (
              <div key={item.id} className={`store-item-card ${isOwned ? 'owned' : ''}`}>
                <div className="store-item-preview">
                  <span className="store-emoji">{item.icon}</span>
                  {isPlaced && <span className="placed-ribbon">✨ In Room</span>}
                </div>
                <div className="store-item-info">
                  <h4>{item.name}</h4>
                  <p>{item.description}</p>
                </div>
                <div className="store-item-footer">
                  {!isOwned ? (
                    <button
                      type="button"
                      className={`candy-btn full-w ${canAfford ? 'gold' : 'disabled'}`}
                      disabled={!canAfford}
                      onClick={() => onBuyDecoration(item)}
                    >
                      {canAfford
                        ? `🪙 Buy • ${item.price} Coins`
                        : `🔒 ${item.price} Coins (Need ${item.price - safeCoins} more)`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`candy-btn full-w ${isPlaced ? 'green' : 'blue'}`}
                      onClick={() => onTogglePlaceDecoration(item.id)}
                    >
                      {isPlaced ? '✅ Placed in Room' : '📦 Put in My Room'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
