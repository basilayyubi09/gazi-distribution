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

type BrandCardProps = {
  readonly mode: 'intro' | 'outro';
  readonly roleTitle: string;
  readonly badgeText: string;
  readonly accentHex: string;
  readonly bullets: readonly string[];
};

export const BrandCardScene: React.FC<BrandCardProps> = ({
  mode,
  roleTitle,
  badgeText,
  accentHex,
  bullets,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoScale = interpolate(frame, [0, 0.7 * fps], [0.7, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.spring({ damping: 14, mass: 0.9 }),
  });

  const titleOpacity = interpolate(frame, [0.2 * fps, 0.8 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(160deg, #02140e 0%, #04261c 48%, #020617 100%)',
        padding: '110px 80px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
        color: '#ffffff',
      }}
    >
      {/* Decorative top gold rule */}
      <div
        style={{
          height: 6,
          width: interpolate(frame, [0, 0.8 * fps], [0, 920], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
            easing: Easing.bezier(0.16, 1, 0.3, 1),
          }),
          borderRadius: 999,
          background: `linear-gradient(90deg, ${accentHex}, #fbbf24)`,
        }}
      />

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 32 }}>
        <div
          style={{
            width: 210,
            height: 210,
            borderRadius: '50%',
            padding: 8,
            background: `linear-gradient(135deg, ${accentHex}, #fbbf24)`,
            boxShadow: '0 24px 70px rgba(16, 185, 129, 0.35)',
            scale: String(logoScale),
          }}
        >
          <Img
            src={staticFile('gazi-logo.jpg')}
            style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
          />
        </div>

        <div
          style={{
            padding: '14px 36px',
            borderRadius: 999,
            backgroundColor: `${accentHex}26`,
            border: `2px solid ${accentHex}`,
            color: '#a7f3d0',
            fontSize: 30,
            fontWeight: 800,
            letterSpacing: 2,
            textTransform: 'uppercase',
            opacity: titleOpacity,
          }}
        >
          {badgeText}
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: 78,
            lineHeight: 1.12,
            fontWeight: 900,
            opacity: titleOpacity,
            color: '#ffffff',
          }}
        >
          {roleTitle}
        </h1>

        <p
          style={{
            margin: 0,
            fontSize: 38,
            lineHeight: 1.4,
            color: '#cbd5e1',
            fontWeight: 600,
            opacity: titleOpacity,
          }}
        >
          {mode === 'intro'
            ? 'GAZI WELLNESS PVT LTD — Complete A-to-Z Mobile Guide'
            : 'Daily & Monthly Action Checklist'}
        </p>
      </div>

      {/* Checklist Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {bullets.map((b, idx) => {
          const start = (0.5 + idx * 0.28) * fps;
          const bOpacity = interpolate(frame, [start, start + 0.45 * fps], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          const bY = interpolate(frame, [start, start + 0.45 * fps], [28, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
            easing: Easing.bezier(0.16, 1, 0.3, 1),
          });
          return (
            <div
              key={idx}
              style={{
                opacity: bOpacity,
                translate: `0px ${bY}px`,
                display: 'flex',
                alignItems: 'center',
                gap: 22,
                padding: '24px 30px',
                borderRadius: 24,
                backgroundColor: 'rgba(15, 23, 42, 0.85)',
                border: '2px solid rgba(255, 255, 255, 0.14)',
                fontSize: 34,
                fontWeight: 700,
                color: '#f8fafc',
              }}
            >
              <span
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  backgroundColor: accentHex,
                  color: '#020617',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 26,
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                {idx + 1}
              </span>
              <span>{b}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
