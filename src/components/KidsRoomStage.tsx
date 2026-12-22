import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import {
  KidsRoomScene,
  type FloatingNoticeEvent,
  type KidsRoomSceneProps,
  type MealBatchAnim,
} from '../game/KidsRoomScene';

interface KidsRoomStageProps {
  sceneProps: KidsRoomSceneProps;
  fullScreen?: boolean;
  mealAnim?: MealBatchAnim | null;
  noticeEvent?: FloatingNoticeEvent | null;
}

export function KidsRoomStage({
  sceneProps,
  fullScreen = false,
  mealAnim,
  noticeEvent,
}: KidsRoomStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<KidsRoomScene | null>(null);
  const lastMealSeq = useRef<number>(0);
  const lastNoticeSeq = useRef<number>(0);

  useEffect(() => {
    if (!hostRef.current) return;
    const scene = new KidsRoomScene();
    sceneRef.current = scene;
    scene.updateRoomState(sceneProps);

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current,
      width: fullScreen ? hostRef.current.clientWidth || window.innerWidth : 800,
      height: fullScreen ? hostRef.current.clientHeight || window.innerHeight : 460,
      backgroundColor: '#fef3c7',
      antialias: true,
      scale: fullScreen
        ? {
            mode: Phaser.Scale.RESIZE,
            width: '100%',
            height: '100%',
          }
        : {
            mode: Phaser.Scale.FIT,
            autoCenter: Phaser.Scale.CENTER_BOTH,
          },
      scene: [scene],
    });

    return () => {
      sceneRef.current = null;
      game.destroy(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullScreen]);

  useEffect(() => {
    sceneRef.current?.updateRoomState(sceneProps);
  }, [sceneProps]);

  useEffect(() => {
    if (mealAnim && mealAnim.seq !== lastMealSeq.current) {
      lastMealSeq.current = mealAnim.seq;
      sceneRef.current?.playMealDish(mealAnim);
    }
  }, [mealAnim]);

  useEffect(() => {
    if (noticeEvent && noticeEvent.seq !== lastNoticeSeq.current) {
      lastNoticeSeq.current = noticeEvent.seq;
      sceneRef.current?.playNotice(noticeEvent);
    }
  }, [noticeEvent]);

  return (
    <div
      ref={hostRef}
      className={fullScreen ? 'kids-phaser-fullscreen' : 'kids-phaser-host'}
      aria-label={sceneProps.mode === 'studio' ? 'Character Creator Preview Stage' : 'Kids Room Stage'}
    />
  );
}
