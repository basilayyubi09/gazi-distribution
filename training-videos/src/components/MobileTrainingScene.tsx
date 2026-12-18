import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { TrainingLevel, TrainingSceneDef } from '../types';

type Props = {
  readonly scene: TrainingSceneDef;
  readonly accentHex: string;
};

const LEVEL_COLORS: Record<TrainingLevel, { readonly bg: string; readonly text: string; readonly border: string }> = {
  BASIC: { bg: '#064e3b', text: '#6ee7b7', border: '#10b981' },
  INTERMEDIATE: { bg: '#0c4a6e', text: '#7dd3fc', border: '#38bdf8' },
  ADVANCED: { bg: '#78350f', text: '#fde68a', border: '#f59e0b' },
};

export const MobileTrainingScene: React.FC<Props> = ({ scene, accentHex }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Determine active step and local frame inside that step
  let accFrames = 0;
  let activeIdx = 0;
  let localFrame = frame;
  for (let i = 0; i < scene.steps.length; i++) {
    const dur = Math.round(scene.steps[i].durationSec * fps);
    if (frame < accFrames + dur || i === scene.steps.length - 1) {
      activeIdx = i;
      localFrame = Math.max(0, frame - accFrames);
      break;
    }
    accFrames += dur;
  }

  const activeStep = scene.steps[activeIdx];
  const prevStep = activeIdx > 0 ? scene.steps[activeIdx - 1] : activeStep;
  const lvlStyle = LEVEL_COLORS[scene.level];

  const headerOpacity = interpolate(frame, [0, 0.35 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const phoneScale = interpolate(frame, [0, 0.45 * fps], [0.94, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.spring({ damping: 18 }),
  });

  // Smooth animated cursor travel between previous step tap & active step tap
  const moveDur = Math.round(0.55 * fps);
  const pointerX = interpolate(localFrame, [0, moveDur], [prevStep.tap.xPct, activeStep.tap.xPct], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const pointerY = interpolate(localFrame, [0, moveDur], [prevStep.tap.yPct, activeStep.tap.yPct], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const pulseCycle = (localFrame % Math.round(1.1 * fps)) / Math.round(1.1 * fps);
  const ringScale = interpolate(pulseCycle, [0, 1], [0.7, 1.95]);
  const ringOpacity = interpolate(pulseCycle, [0, 1], [0.95, 0]);

  const loupeScale = interpolate(localFrame, [0.2 * fps, 1.2 * fps], [1.9, 2.2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  });

  const alignLeft = pointerX > 52;

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(180deg, #020813 0%, #051c16 54%, #020617 100%)',
        padding: '84px 56px 84px 56px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
        color: '#ffffff',
      }}
    >
      {/* TOP BAR: LEVEL BADGE + SCENE TITLE */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, opacity: headerOpacity }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                padding: '7px 18px',
                borderRadius: 999,
                backgroundColor: lvlStyle.bg,
                border: `2px solid ${lvlStyle.border}`,
                color: lvlStyle.text,
                fontSize: 22,
                fontWeight: 900,
                letterSpacing: 1.5,
              }}
            >
              {scene.level}
            </span>
            <span
              style={{
                padding: '7px 18px',
                borderRadius: 999,
                backgroundColor: `${accentHex}22`,
                border: `2px solid ${accentHex}`,
                color: '#e2e8f0',
                fontSize: 22,
                fontWeight: 800,
              }}
            >
              {scene.stepLabel}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Img
              src={staticFile('gazi-logo.jpg')}
              style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover', border: '2px solid #fbbf24' }}
            />
            <span style={{ fontSize: 22, fontWeight: 800, color: '#fde68a' }}>GAZI WELLNESS</span>
          </div>
        </div>

        <h2 style={{ margin: 0, fontSize: 50, lineHeight: 1.1, fontWeight: 900, color: '#ffffff' }}>
          {scene.title}
        </h2>
        <p style={{ margin: 0, fontSize: 28, lineHeight: 1.28, fontWeight: 600, color: '#cbd5e1' }}>
          {scene.subtitle}
        </p>
      </div>

      {/* MIDDLE SHOWCASE: LEFT PHONE + RIGHT LIVE ZOOM LOUPE & STEP FLOW */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 28,
          paddingTop: 14,
          paddingBottom: 14,
        }}
      >
        {/* LEFT: REAL MOBILE DEVICE FRAME (490 x 1060) */}
        <div
          style={{
            position: 'relative',
            width: 492,
            height: 1064,
            borderRadius: 52,
            padding: 13,
            background: 'linear-gradient(145deg, #334155, #0f172a)',
            boxShadow: `0 26px 80px rgba(0,0,0,0.78), 0 0 0 3px ${accentHex}66`,
            scale: String(phoneScale),
            flexShrink: 0,
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              borderRadius: 40,
              overflow: 'hidden',
              backgroundColor: '#020617',
            }}
          >
            <Img
              src={staticFile(activeStep.image)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'top center',
              }}
            />

            {/* Animated Tap Cursor & Expanding Ring */}
            <div
              style={{
                position: 'absolute',
                left: `${pointerX}%`,
                top: `${pointerY}%`,
                pointerEvents: 'none',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: -32,
                  top: -32,
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  border: `4.5px solid ${accentHex}`,
                  backgroundColor: `${accentHex}33`,
                  scale: String(ringScale),
                  opacity: ringOpacity,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: -12,
                  top: -12,
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  backgroundColor: '#fbbf24',
                  border: '3.5px solid #020617',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.7)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: pointerY > 80 ? -58 : 22,
                  left: alignLeft ? undefined : -14,
                  right: alignLeft ? -14 : undefined,
                  backgroundColor: '#020617',
                  border: '2px solid #fbbf24',
                  color: '#fef08a',
                  padding: '6px 14px',
                  borderRadius: 12,
                  fontSize: 20,
                  fontWeight: 800,
                  whiteSpace: 'nowrap',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.75)',
                }}
              >
                {activeStep.tap.label}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: 2.2x ZOOM LOUPE + ACTIVE STEP FLOW + PRO RULE */}
        <div
          style={{
            flex: 1,
            height: 1064,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 18,
          }}
        >
          {/* CARD 1: 2.2x ZOOM DETAIL MAGNIFIER */}
          <div
            style={{
              borderRadius: 26,
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              border: `2.5px solid ${accentHex}`,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: '0 16px 40px rgba(0,0,0,0.55)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 19, fontWeight: 900, color: '#fbbf24', letterSpacing: 1 }}>
                ZOOM VIEW · STEP {activeIdx + 1}
              </span>
              <span style={{ fontSize: 18, fontWeight: 700, color: '#a7f3d0' }}>
                Tap Target
              </span>
            </div>
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: 290,
                borderRadius: 18,
                overflow: 'hidden',
                border: '2px solid rgba(255,255,255,0.16)',
                backgroundColor: '#020617',
              }}
            >
              <Img
                src={staticFile(activeStep.image)}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: `${activeStep.tap.xPct}% ${activeStep.tap.yPct}%`,
                  scale: String(loupeScale),
                  transformOrigin: `${activeStep.tap.xPct}% ${activeStep.tap.yPct}%`,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  boxShadow: 'inset 0 0 28px rgba(2,6,23,0.65)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          </div>

          {/* CARD 2: STEP-BY-STEP HOW-TO CHECKLIST */}
          <div
            style={{
              flex: 1,
              borderRadius: 26,
              backgroundColor: 'rgba(15, 23, 42, 0.88)',
              border: '2px solid rgba(255,255,255,0.14)',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ fontSize: 20, fontWeight: 900, color: '#94a3b8', letterSpacing: 1 }}>
              HOW TO DO IT ({activeIdx + 1}/{scene.steps.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {scene.steps.map((st, idx) => {
                const isDone = idx < activeIdx;
                const isCurr = idx === activeIdx;
                return (
                  <div
                    key={st.id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 12,
                      padding: '13px 14px',
                      borderRadius: 16,
                      backgroundColor: isCurr
                        ? `${accentHex}26`
                        : isDone
                          ? 'rgba(16,185,129,0.08)'
                          : 'rgba(255,255,255,0.04)',
                      border: isCurr
                        ? `2px solid ${accentHex}`
                        : '1.5px solid rgba(255,255,255,0.1)',
                      opacity: idx > activeIdx ? 0.55 : 1,
                    }}
                  >
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        backgroundColor: isCurr ? '#fbbf24' : isDone ? '#10b981' : '#334155',
                        color: isCurr || isDone ? '#020617' : '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 18,
                        fontWeight: 900,
                        flexShrink: 0,
                      }}
                    >
                      {isDone ? '✓' : idx + 1}
                    </span>
                    <div style={{ fontSize: 23, lineHeight: 1.28, fontWeight: isCurr ? 800 : 600, color: '#f8fafc' }}>
                      {st.stepTitle}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CARD 3: KEY RULE / PRO TIP */}
          <div
            style={{
              borderRadius: 22,
              backgroundColor: 'rgba(245, 158, 11, 0.14)',
              border: '2px solid rgba(251, 191, 36, 0.45)',
              padding: '14px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ fontSize: 18, fontWeight: 900, color: '#fbbf24', letterSpacing: 1 }}>
              PRO RULE
            </div>
            <div style={{ fontSize: 22, lineHeight: 1.3, fontWeight: 700, color: '#fef3c7' }}>
              {scene.proTip}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM VOICEOVER / HINGLISH CAPTION BAR */}
      <div
        style={{
          padding: '22px 28px',
          borderRadius: 24,
          backgroundColor: 'rgba(2, 6, 23, 0.94)',
          border: `2.5px solid ${accentHex}99`,
          boxShadow: '0 14px 38px rgba(0,0,0,0.6)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 20, fontWeight: 900, color: '#fbbf24', letterSpacing: 1.2 }}>
            LIVE VOICEOVER STEP {activeIdx + 1}
          </span>
          <span style={{ fontSize: 20, fontWeight: 700, color: '#94a3b8' }}>
            {activeStep.tap.label}
          </span>
        </div>
        <div style={{ fontSize: 31, lineHeight: 1.35, fontWeight: 700, color: '#f8fafc' }}>
          {activeStep.caption}
        </div>
      </div>
    </AbsoluteFill>
  );
};
