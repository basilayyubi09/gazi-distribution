export type TrainingLevel = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';

export type TapHighlight = {
  readonly xPct: number; // 0-100 inside mobile screenshot
  readonly yPct: number; // 0-100 inside mobile screenshot
  readonly label: string;
};

export type SceneStep = {
  readonly id: string;
  readonly image: string;
  readonly stepTitle: string;
  readonly tap: TapHighlight;
  readonly caption: string;
  readonly durationSec: number;
};

export type TrainingSceneDef = {
  readonly id: string;
  readonly level: TrainingLevel;
  readonly stepLabel: string;
  readonly title: string;
  readonly subtitle: string;
  readonly proTip: string;
  readonly steps: readonly SceneStep[];
  readonly voiceoverScript: string;
};

export type TrainingVideoProps = {
  readonly roleTitle: string;
  readonly badgeText: string;
  readonly accentHex: string;
  readonly voiceoverFile: string;
};
