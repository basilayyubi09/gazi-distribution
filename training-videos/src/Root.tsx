import React from 'react';
import { Composition, Folder } from 'remotion';
import { TrainingVideoComp } from './components/TrainingVideoComp';
import {
  ADMIN_INTRO_BULLETS,
  ADMIN_OUTRO_BULLETS,
  ADMIN_SCENES,
  computeTotalFrames,
  SUPERADMIN_INTRO_BULLETS,
  SUPERADMIN_OUTRO_BULLETS,
  SUPERADMIN_SCENES,
  TELECALLER_INTRO_BULLETS,
  TELECALLER_OUTRO_BULLETS,
  TELECALLER_SCENES,
} from './data/scripts';
import type { TrainingVideoProps } from './types';

const TelecallerComposition: React.FC<TrainingVideoProps> = (props) => (
  <TrainingVideoComp
    {...props}
    scenes={TELECALLER_SCENES}
    introBullets={TELECALLER_INTRO_BULLETS}
    outroBullets={TELECALLER_OUTRO_BULLETS}
  />
);

const AdminComposition: React.FC<TrainingVideoProps> = (props) => (
  <TrainingVideoComp
    {...props}
    scenes={ADMIN_SCENES}
    introBullets={ADMIN_INTRO_BULLETS}
    outroBullets={ADMIN_OUTRO_BULLETS}
  />
);

const SuperAdminComposition: React.FC<TrainingVideoProps> = (props) => (
  <TrainingVideoComp
    {...props}
    scenes={SUPERADMIN_SCENES}
    introBullets={SUPERADMIN_INTRO_BULLETS}
    outroBullets={SUPERADMIN_OUTRO_BULLETS}
  />
);

export const RemotionRoot: React.FC = () => {
  return (
    <Folder name="Gazi-Mobile-Training">
      <Composition
        id="TelecallerTrainingMobile"
        component={TelecallerComposition}
        durationInFrames={computeTotalFrames(TELECALLER_SCENES, 30)}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          roleTitle: 'Telecaller Portal Guide',
          badgeText: 'Module 1 · Call Desk & Sales Team',
          accentHex: '#10b981',
          voiceoverFile: 'audio/telecaller.mp3',
        }}
      />
      <Composition
        id="AdminTrainingMobile"
        component={AdminComposition}
        durationInFrames={computeTotalFrames(ADMIN_SCENES, 30)}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          roleTitle: 'Admin & Operations Guide',
          badgeText: 'Module 2 · Zone & Order Manager',
          accentHex: '#38bdf8',
          voiceoverFile: 'audio/admin.mp3',
        }}
      />
      <Composition
        id="SuperAdminTrainingMobile"
        component={SuperAdminComposition}
        durationInFrames={computeTotalFrames(SUPERADMIN_SCENES, 30)}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          roleTitle: 'Super Admin Security Guide',
          badgeText: 'Module 3 · Team, Devices & Cloud',
          accentHex: '#f59e0b',
          voiceoverFile: 'audio/super_admin.mp3',
        }}
      />
    </Folder>
  );
};
