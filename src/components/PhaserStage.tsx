import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { SimulatorScene, type SimulatorState } from '../game/SimulatorScene';
import type { FoodItem } from '../data/gameAssets';

interface PhaserStageProps {
  state: SimulatorState;
  feedEvent: { food: FoodItem; seq: number } | null;
}

export function PhaserStage({ state, feedEvent }: PhaserStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SimulatorScene | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new SimulatorScene();
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: containerRef.current,
      width: 760,
      height: 440,
      transparent: false,
      backgroundColor: '#6ec6ff',
      antialias: true,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [scene],
    });
    gameRef.current = game;

    return () => {
      sceneRef.current = null;
      game.destroy(true);
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateSimulatorState(state);
  }, [state]);

  useEffect(() => {
    if (feedEvent) {
      sceneRef.current?.feedFood(feedEvent.food);
    }
  }, [feedEvent]);

  return (
    <div
      ref={containerRef}
      className="phaser-stage-host"
      aria-label="Phaser 2D Character Asset Simulator"
    />
  );
}
