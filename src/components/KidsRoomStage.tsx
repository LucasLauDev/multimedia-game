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
  onDecorationMoved?: (id: string, x: number, y: number) => void;
}

export function KidsRoomStage({
  sceneProps,
  fullScreen = false,
  mealAnim,
  noticeEvent,
  onDecorationMoved,
}: KidsRoomStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<KidsRoomScene | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const lastMealSeq = useRef<number>(0);
  const lastNoticeSeq = useRef<number>(0);
  const moveHandlerRef = useRef(onDecorationMoved);
  moveHandlerRef.current = onDecorationMoved;

  useEffect(() => {
    if (!hostRef.current) return;
    const scene = new KidsRoomScene();
    sceneRef.current = scene;
    scene.updateRoomState(sceneProps);
    scene.setDecorationMoveHandler((id, x, y) => moveHandlerRef.current?.(id, x, y));

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current,
      width: fullScreen ? hostRef.current.clientWidth || window.innerWidth : 800,
      height: fullScreen ? hostRef.current.clientHeight || window.innerHeight : 460,
      backgroundColor: '#fef3c7',
      antialias: true,
      input: {
        mouse: true,
        touch: true,
        activePointers: 2,
      },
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
    gameRef.current = game;

    return () => {
      sceneRef.current = null;
      gameRef.current = null;
      game.destroy(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullScreen]);

  useEffect(() => {
    sceneRef.current?.updateRoomState(sceneProps);
  }, [sceneProps]);

  useEffect(() => {
    if (!fullScreen) return;
    const host = hostRef.current;
    if (!host) return;

    const syncVisibleRoom = () => {
      const nav = document.querySelector('.kids-sidebar');
      const navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight - 96;
      const nextTop = '0px';
      const nextBottom = `${Math.max(0, Math.ceil(window.innerHeight - navTop))}px`;
      if (host.style.top !== nextTop || host.style.bottom !== nextBottom) {
        host.style.top = nextTop;
        host.style.bottom = nextBottom;
      }
      gameRef.current?.scale.refresh();
    };

    syncVisibleRoom();
    window.addEventListener('resize', syncVisibleRoom);
    const observer = new ResizeObserver(syncVisibleRoom);
    const nav = document.querySelector('.kids-sidebar');
    if (nav) observer.observe(nav);
    observer.observe(host);

    return () => {
      window.removeEventListener('resize', syncVisibleRoom);
      observer.disconnect();
    };
  }, [fullScreen]);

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
      aria-label={
        sceneProps.mode === 'studio'
          ? 'Character Creator Preview Stage'
          : sceneProps.mode === 'exercise'
            ? 'Exercise Workout Stage'
            : 'Kids Room Stage'
      }
    />
  );
}
