import React from 'react';
import { Audio } from '@remotion/media';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { staticFile, useVideoConfig } from 'remotion';
import type { TrainingSceneDef, TrainingVideoProps } from '../types';
import { getSceneDurationSec, INTRO_SEC, OUTRO_SEC, TRANSITION_FRAMES } from '../data/scripts';
import { BrandCardScene } from './BrandCardScene';
import { MobileTrainingScene } from './MobileTrainingScene';

type CompProps = TrainingVideoProps & {
  readonly scenes: readonly TrainingSceneDef[];
  readonly introBullets: readonly string[];
  readonly outroBullets: readonly string[];
};

export const TrainingVideoComp: React.FC<CompProps> = ({
  roleTitle,
  badgeText,
  accentHex,
  voiceoverFile,
  scenes,
  introBullets,
  outroBullets,
}) => {
  const { fps } = useVideoConfig();

  return (
    <>
      {voiceoverFile ? <Audio src={staticFile(voiceoverFile)} /> : null}
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={INTRO_SEC * fps}>
          <BrandCardScene
            mode="intro"
            roleTitle={roleTitle}
            badgeText={badgeText}
            accentHex={accentHex}
            bullets={introBullets}
          />
        </TransitionSeries.Sequence>

        {scenes.map((sc) => (
          <React.Fragment key={sc.id}>
            <TransitionSeries.Transition
              presentation={fade()}
              timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
            />
            <TransitionSeries.Sequence durationInFrames={Math.round(getSceneDurationSec(sc) * fps)}>
              <MobileTrainingScene scene={sc} accentHex={accentHex} />
            </TransitionSeries.Sequence>
          </React.Fragment>
        ))}

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />
        <TransitionSeries.Sequence durationInFrames={OUTRO_SEC * fps}>
          <BrandCardScene
            mode="outro"
            roleTitle={roleTitle}
            badgeText={badgeText}
            accentHex={accentHex}
            bullets={outroBullets}
          />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </>
  );
};
