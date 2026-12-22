import type { FoodItem } from './gameAssets.ts';
import type { BodyStateId, ExerciseId } from '../game/rig.ts';

export interface ExpressionConditionInput {
  hearts: number;
  fullness: number;
  stamina: number;
  weightScore: number;
  activeExercise: ExerciseId;
  transientMood?: string | null;
}

/**
 * System-controlled facial expression engine.
 * Players cannot pick facial expressions manually; the hero's face automatically
 * reflects their current health, hunger/fullness zone, energy stamina, body state, and reactions.
 */
export function getAutoCharacterExpression(input: ExpressionConditionInput): string {
  if (input.transientMood) return input.transientMood;
  if (input.hearts <= 25) return 'sad';
  if (input.hearts <= 45) return 'worried';
  if (input.stamina <= 20) return 'tired';
  if (input.fullness <= 25) return 'sad';
  if (input.fullness >= 88) return 'worried';
  if (input.fullness > 75) return 'surprised';
  if (input.weightScore >= 70 && input.activeExercise === 'standing') return 'worried';
  if (input.activeExercise !== 'standing') return 'excited';
  if (
    input.hearts >= 90 &&
    input.fullness >= 35 &&
    input.fullness <= 68 &&
    input.stamina >= 80 &&
    input.weightScore < 40
  ) {
    return 'excited';
  }
  return 'happy';
}

export type FullnessZone = 'hungry' | 'healthy' | 'overfull';

export interface FullnessZoneInfo {
  zone: FullnessZone;
  label: string;
  shortLabel: string;
  color: string;
  advice: string;
}

export function getFullnessZone(fullness: number): FullnessZoneInfo {
  if (fullness <= 25) {
    return {
      zone: 'hungry',
      label: 'Too Hungry (Red Zone)',
      shortLabel: 'Hungry!',
      color: '#ef4444',
      advice: 'Your tummy needs healthy fuel! Open the Refrigerator and build a balanced meal dish before exercising.',
    };
  }
  if (fullness <= 75) {
    return {
      zone: 'healthy',
      label: 'Healthy Fullness (Green Zone)',
      shortLabel: 'Balanced!',
      color: '#22c55e',
      advice: 'Awesome! Your fullness is right in the green zone—great energy to play and stay healthy!',
    };
  }
  return {
    zone: 'overfull',
    label: 'Too Full! Obesity Risk (Red Zone)',
    shortLabel: 'Overfull!',
    color: '#ef4444',
    advice: 'Careful! Eating too much puts your tummy in the red overfull zone. Let’s do some fun exercise to burn extra energy!',
  };
}

export function bodyStateFromWeight(weightScore: number): BodyStateId {
  if (weightScore >= 70) return 'obesity';
  if (weightScore >= 40) return 'medium';
  return 'healthy';
}

export type PyramidTierId = 'grains' | 'produce' | 'dairy' | 'protein' | 'sugars';

export interface PyramidBreakdown {
  grains: number;
  produce: number; // fruits & vegetables
  dairy: number; // milk, water, unsweetened drinks
  protein: number;
  sugars: number; // treats, sodas, pastries, fried chips
}

export function classifyFoodOnPyramid(food: FoodItem): PyramidTierId {
  if (food.rarity === 'treat') return 'sugars';
  if (food.category === 'fruits' || food.category === 'vegetables') return 'produce';
  if (food.category === 'protein') return 'protein';
  if (food.category === 'drinks') return 'dairy';
  return 'grains';
}

export interface MealEvaluation {
  stars: 1 | 2 | 3 | 4 | 5;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  title: string;
  summary: string;
  narrationKey: 'diet_super' | 'diet_good' | 'diet_unhealthy' | 'diet_overfull';
  totalCalories: number;
  fullnessDelta: number;
  newFullness: number;
  newZone: FullnessZone;
  heartDelta: number;
  weightDelta: number;
  coinsEarned: number;
  pyramid: PyramidBreakdown;
  highlights: string[];
}

export function evaluateMealDish(foods: FoodItem[], currentFullness: number): MealEvaluation {
  const pyramid: PyramidBreakdown = { grains: 0, produce: 0, dairy: 0, protein: 0, sugars: 0 };
  let totalCalories = 0;
  let rawHealth = 0;
  let rawWeight = 0;

  for (const f of foods) {
    pyramid[classifyFoodOnPyramid(f)] += 1;
    totalCalories += f.effects.calories;
    rawHealth += f.effects.health;
    rawWeight += f.effects.weightDelta;
  }

  // Fullness gain scaled realistically for a meal of 2-5 items
  const baseFullnessGain = Math.max(10, Math.min(54, Math.round(totalCalories / 13 + foods.length * 3.5)));
  const newFullness = Math.max(0, Math.min(100, Math.round(currentFullness + baseFullnessGain)));
  const newZone = getFullnessZone(newFullness).zone;

  const healthyGroupsCovered =
    (pyramid.grains > 0 ? 1 : 0) +
    (pyramid.produce > 0 ? 1 : 0) +
    (pyramid.protein > 0 ? 1 : 0) +
    (pyramid.dairy > 0 ? 1 : 0);

  let score = 50;
  score += pyramid.produce * 16;
  score += healthyGroupsCovered * 9;
  if (pyramid.grains >= 1 && pyramid.grains <= 2) score += 8;
  if (pyramid.protein >= 1 && pyramid.protein <= 2) score += 8;
  score -= pyramid.sugars * 24;

  if (foods.length === 1) {
    score -= 10; // single item isn't a complete balanced meal
  }
  if (totalCalories > 750) {
    score -= 18;
  }

  const wentOverfull = newFullness > 75;
  const alreadyOverfull = currentFullness > 75;
  if (wentOverfull) {
    score -= alreadyOverfull ? 32 : 20;
  }

  score = Math.max(5, Math.min(100, Math.round(score)));

  let stars: 1 | 2 | 3 | 4 | 5;
  if (score >= 86) stars = 5;
  else if (score >= 70) stars = 4;
  else if (score >= 52) stars = 3;
  else if (score >= 34) stars = 2;
  else stars = 1;

  const gradeMap: Record<1 | 2 | 3 | 4 | 5, MealEvaluation['grade']> = {
    5: 'S',
    4: 'A',
    3: 'B',
    2: 'C',
    1: 'D',
  };

  // Heart delta calculation
  let heartDelta = Math.round(rawHealth * 0.42);
  if (pyramid.sugars >= 2) heartDelta = Math.min(-8, heartDelta - 8);
  else if (pyramid.sugars === 1 && pyramid.produce === 0) heartDelta = Math.min(-5, heartDelta - 5);

  if (wentOverfull) {
    const overAmount = newFullness - 75;
    heartDelta -= Math.max(8, Math.round(overAmount * 0.55));
  } else if (stars >= 4 && newZone === 'healthy') {
    heartDelta = Math.max(8, Math.min(18, heartDelta));
  }
  heartDelta = Math.max(-24, Math.min(20, heartDelta));

  // Weight delta calculation
  let weightDelta = Math.round(rawWeight * 0.55);
  if (wentOverfull) {
    weightDelta += alreadyOverfull ? 16 : 11;
  } else if (stars >= 4 && pyramid.sugars === 0) {
    weightDelta = Math.min(-3, weightDelta);
  }

  // Coins reward — NEVER negative!
  const coinsTable: Record<1 | 2 | 3 | 4 | 5, number> = {
    5: 25,
    4: 18,
    3: 10,
    2: 4,
    1: 0,
  };
  const coinsEarned = wentOverfull && alreadyOverfull ? 0 : coinsTable[stars];

  const highlights: string[] = [];
  if (pyramid.produce >= 2) highlights.push('🥦 Awesome Fruits & Veggies boost vitamins and fiber!');
  else if (pyramid.produce === 0) highlights.push('🍎 Tip: Add Fruits or Veggies from the green pyramid row next time!');

  if (pyramid.sugars === 0) highlights.push('✨ Zero sugary/fried junk treats—your heart loves that!');
  else if (pyramid.sugars >= 2) highlights.push('🍭 Too many Sugars & Fried Snacks from the top of the pyramid hurt Hearts!');
  else highlights.push('🍪 Includes 1 occasional treat—balance it with active play!');

  if (healthyGroupsCovered >= 3) highlights.push('🏆 Great variety across the Food Pyramid!');
  if (wentOverfull) highlights.push('⚠️ Tummy entered the RED Overfull zone! Do some exercise to avoid obesity.');

  let title = 'Balanced Meal!';
  let summary = 'Nice job mixing foods on your plate!';
  let narrationKey: MealEvaluation['narrationKey'] = 'diet_good';

  if (wentOverfull) {
    title = 'Whoa, Too Full!';
    summary = 'Eating past the Green Zone pushes fullness into Red and raises obesity risk. Time to exercise!';
    narrationKey = 'diet_overfull';
  } else if (stars === 5) {
    title = 'Super Pyramid Plate!';
    summary = 'Amazing balance of healthy Food Pyramid groups with plenty of vitamins and steady energy!';
    narrationKey = 'diet_super';
  } else if (stars === 4) {
    title = 'Great Healthy Meal!';
    summary = 'Smart food choices that keep your heart strong and fullness right on track!';
    narrationKey = 'diet_good';
  } else if (stars <= 2) {
    title = 'Unbalanced Treat Plate';
    summary = 'Too much sugar or fried food drains your Hearts and adds extra body weight. Check the Food Pyramid!';
    narrationKey = 'diet_unhealthy';
  }

  return {
    stars,
    grade: gradeMap[stars],
    title,
    summary,
    narrationKey,
    totalCalories,
    fullnessDelta: newFullness - currentFullness,
    newFullness,
    newZone,
    heartDelta,
    weightDelta,
    coinsEarned,
    pyramid,
    highlights,
  };
}

// ==================== ROOM DECORATIONS STORE ====================
export type DecorationCategory = 'rugs' | 'wall' | 'plants' | 'toys';
export type PlacementKind = 'floor' | 'wall' | 'bed';

export interface RoomDecoration {
  id: string;
  name: string;
  category: DecorationCategory;
  placement: PlacementKind;
  extraPlacements?: PlacementKind[];
  price: number;
  icon: string;
  description: string;
  // Normalized coordinates (0..1) inside the 760x440 Kids Room canvas
  roomPos: { x: number; y: number; depth: number };
}

export const DECORATION_CATEGORIES: { id: DecorationCategory | 'all'; label: string; icon: string }[] = [
  { id: 'all', label: 'All Items', icon: '✨' },
  { id: 'rugs', label: 'Rugs & Mats', icon: '🧶' },
  { id: 'wall', label: 'Wall Art', icon: '🖼️' },
  { id: 'plants', label: 'Plants & Lamps', icon: '🪴' },
  { id: 'toys', label: 'Toys & Buddies', icon: '🧸' },
];

export const ROOM_DECORATIONS: RoomDecoration[] = [
  {
    id: 'rainbow-rug',
    name: 'Rainbow Star Rug',
    category: 'rugs',
    placement: 'floor',
    price: 20,
    icon: '🌈',
    description: 'A soft pastel rainbow rug right in the middle of your room!',
    roomPos: { x: 0.5, y: 0.85, depth: 3 },
  },
  {
    id: 'soccer-mat',
    name: 'Champion Soccer Mat',
    category: 'rugs',
    placement: 'floor',
    price: 25,
    icon: '⚽',
    description: 'Sporty green turf mat that inspires daily movement.',
    roomPos: { x: 0.31, y: 0.88, depth: 3 },
  },
  {
    id: 'pyramid-poster',
    name: 'Healthy Hero Poster',
    category: 'wall',
    placement: 'wall',
    price: 15,
    icon: '🦸',
    description: 'Colorful wall poster reminding you to eat smart and stay strong!',
    roomPos: { x: 0.16, y: 0.27, depth: 2 },
  },
  {
    id: 'space-clock',
    name: 'Sunny Planet Clock',
    category: 'wall',
    placement: 'wall',
    price: 30,
    icon: '🪐',
    description: 'Cheerful ringed planet wall clock for active play schedules.',
    roomPos: { x: 0.83, y: 0.22, depth: 2 },
  },
  {
    id: 'trophy-shelf',
    name: 'Golden Star Banner',
    category: 'wall',
    placement: 'wall',
    price: 35,
    icon: '🏆',
    description: 'Sparkling champion pennant hanging proudly by the window.',
    roomPos: { x: 0.41, y: 0.23, depth: 2 },
  },
  {
    id: 'sunflower-pot',
    name: 'Happy Sunflower Pot',
    category: 'plants',
    placement: 'floor',
    price: 20,
    icon: '🌻',
    description: 'Bright blooming sunflower that brings fresh nature indoors.',
    roomPos: { x: 0.74, y: 0.73, depth: 6 },
  },
  {
    id: 'star-lamp',
    name: 'Cozy Starlight Lamp',
    category: 'plants',
    placement: 'floor',
    price: 35,
    icon: '🌟',
    description: 'Warm glowing floor lamp for relaxing bedtime reading.',
    roomPos: { x: 0.38, y: 0.67, depth: 4 },
  },
  {
    id: 'monstera-plant',
    name: 'Leafy Green Sprout',
    category: 'plants',
    placement: 'floor',
    price: 25,
    icon: '🪴',
    description: 'Lush potted plant sitting neatly beside the sunny window.',
    roomPos: { x: 0.63, y: 0.68, depth: 4 },
  },
  {
    id: 'teddy-buddy',
    name: 'Cuddly Bear Buddy',
    category: 'toys',
    placement: 'floor',
    extraPlacements: ['bed'],
    price: 30,
    icon: '🧸',
    description: 'Smiling plush teddy bear cheering on your healthy habits!',
    roomPos: { x: 0.23, y: 0.78, depth: 7 },
  },
  {
    id: 'sports-ball',
    name: 'Bouncy Basketball',
    category: 'toys',
    placement: 'floor',
    price: 20,
    icon: '🏀',
    description: 'Ready for outdoor hoops and active cardio fun!',
    roomPos: { x: 0.68, y: 0.86, depth: 8 },
  },
  {
    id: 'globe-stand',
    name: 'Explorer World Globe',
    category: 'toys',
    placement: 'floor',
    price: 40,
    icon: '🌍',
    description: 'Spin the globe and discover healthy foods around the world!',
    roomPos: { x: 0.78, y: 0.83, depth: 7 },
  },
  {
    id: 'kitty-cushion',
    name: 'Sleepy Kitty Cushion',
    category: 'toys',
    placement: 'floor',
    extraPlacements: ['bed'],
    price: 50,
    icon: '🐱',
    description: 'Adorable purring kitty floor pillow—everyone’s favorite reward!',
    roomPos: { x: 0.33, y: 0.79, depth: 7 },
  },
];

// ==================== LEARNING AREA YOUTUBE VIDEOS ====================
export interface LearningVideo {
  id: string;
  youtubeId: string;
  title: string;
  channel: string;
  durationLabel: string;
  watchSecondsRequired: number;
  coinReward: number;
  badge: string;
  summary: string;
  takeaways: string[];
  quizQuestion: {
    prompt: string;
    options: string[];
    correctIndex: number;
  };
}

export const LEARNING_VIDEOS: LearningVideo[] = [
  {
    id: 'what-causes-obesity',
    youtubeId: '9doXchc3wyc',
    title: 'What Causes Obesity? | The Dr. Binocs Show',
    channel: 'Peekaboo Kidz',
    durationLabel: '5 min',
    watchSecondsRequired: 25,
    coinReward: 30,
    badge: 'Obesity Awareness',
    summary: 'Learn how eating too many high-calorie junk foods without active movement causes excess body fat—and how healthy habits keep us strong!',
    takeaways: [
      'Eating more calories than our body uses gets stored as extra fat.',
      'Sugary sodas and fried snacks add lots of calories without helpful nutrients.',
      'Daily active play + balanced meals protect our heart and energy!',
    ],
    quizQuestion: {
      prompt: 'What is the best way to keep a healthy body weight?',
      options: [
        'Balance nutritious meals with daily active exercise',
        'Drink fizzy soda whenever you feel thirsty',
        'Skip all meals so you have zero energy',
      ],
      correctIndex: 0,
    },
  },
  {
    id: 'food-pyramid-kids',
    youtubeId: 'tsgyWIsYvxs',
    title: 'The Food Pyramid | How Foods Affect Your Body',
    channel: 'Peekaboo Kidz',
    durationLabel: '5 min',
    watchSecondsRequired: 25,
    coinReward: 25,
    badge: 'Food Pyramid',
    summary: 'Explore every level of the Food Pyramid—from whole grains and colorful fruits & veggies to protein, dairy, and why sweets sit at the tiny top!',
    takeaways: [
      'Fruits, vegetables, and whole grains give us steady fuel, fiber, and vitamins.',
      'Protein and dairy build strong muscles, bones, and teeth.',
      'Sugars at the top tip of the pyramid should be eaten the least!',
    ],
    quizQuestion: {
      prompt: 'Which group sits at the very top of the Food Pyramid ("Eat the least")?',
      options: ['Fruits & Vegetables', 'Sugars & Sweet Treats', 'Grains & Rice'],
      correctIndex: 1,
    },
  },
  {
    id: 'healthy-nutrients-kids',
    youtubeId: 'a-084pqI05U',
    title: 'Healthy Eating for Kids: Carbs, Proteins & Vitamins',
    channel: 'Smile and Learn',
    durationLabel: '4 min',
    watchSecondsRequired: 20,
    coinReward: 25,
    badge: 'Smart Nutrition',
    summary: 'Discover what carbohydrates, proteins, vitamins, and water actually do inside your growing body!',
    takeaways: [
      'Variety matters: no single food has every vitamin your body needs.',
      'Water is the #1 drink for staying hydrated without added sugar.',
      'Stopping when your tummy feels comfortably full prevents overeating.',
    ],
    quizQuestion: {
      prompt: 'Which drink hydrates your body best with zero added sugar?',
      options: ['Pure Water', 'Brown Sugar Boba Tea', 'Fizzy Soda Can'],
      correctIndex: 0,
    },
  },
  {
    id: 'you-are-what-you-eat',
    youtubeId: 'Awf24_Q55jg',
    title: 'You Are What You Eat! | Healthy Fuel for Play',
    channel: 'SciShow Kids',
    durationLabel: '4 min',
    watchSecondsRequired: 20,
    coinReward: 25,
    badge: 'Active Fuel',
    summary: 'See how colorful healthy foods power your muscles, brain, and heart so you can run, jump, and play!',
    takeaways: [
      'Healthy food acts like clean rocket fuel for playing and learning.',
      'Too much exercise without food or rest makes your body tired.',
      'Listening to your hunger and fullness signals keeps your body happy!',
    ],
    quizQuestion: {
      prompt: 'What happens if you exercise way too hard on an empty stomach?',
      options: [
        'Your body runs low on energy and gets exhausted',
        'You instantly gain 1,000 coins',
        'Vegetables turn into candy',
      ],
      correctIndex: 0,
    },
  },
];

export const KID_NAME_SUGGESTIONS: Record<'male' | 'female', string[]> = {
  male: ['Leo', 'Milo', 'Noah', 'Kai', 'Toby', 'Zack'],
  female: ['Mia', 'Luna', 'Chloe', 'Zoe', 'Ruby', 'Hana'],
};
