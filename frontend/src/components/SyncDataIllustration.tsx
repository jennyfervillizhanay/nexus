import { useId } from 'react';

/** Tres cuerpos de acero con juntas verdes y una marca grabada en el cuerpo central. */
export function SyncDataIllustration() {
  const id = `sync-db-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const paint = (name: string) => `url(#${id}-${name})`;
  const face = (left: number, top: number, bottom: number, radius: number) => {
    const right = left + radius * 2;
    const control = radius * 0.55228475;
    const depth = 17;
    const vertical = depth * 0.55228475;
    return `M${left} ${top}C${left} ${top + vertical} ${56 - control} ${top + depth} 56 ${top + depth}S${right} ${top + vertical} ${right} ${top}V${bottom}C${right} ${bottom + vertical} ${56 + control} ${bottom + depth} 56 ${bottom + depth}S${left} ${bottom + vertical} ${left} ${bottom}Z`;
  };
  const lowerArc = (left: number, y: number, radius: number) =>
    `M${left} ${y}C${left} ${y + 9.389} ${56 - radius * 0.55228475} ${y + 17} 56 ${y + 17}S${left + radius * 2} ${y + 9.389} ${left + radius * 2} ${y}`;
  const mark = [
    'M43 77C44 70.5 49.5 67 56 67C62 67 66 69.5 69 73.3L72 70.8V79.8L63.2 78.6L66 76.1C63.6 72.8 60.8 71.4 56.3 71.4C51.3 71.4 47.8 73.5 46.7 77.5Z',
    'M69 81C68 87.5 62.5 91 56 91C50 91 46 88.5 43 84.7L40 87.2V78.2L48.8 79.4L46 81.9C48.4 85.2 51.2 86.6 55.7 86.6C60.7 86.6 64.2 84.5 65.3 80.5Z',
  ];

  return (
    <svg
      className="sync-database-illustration"
      viewBox="0 0 112 120"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}-steel`}
          x1="6"
          y1="0"
          x2="106"
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--sync-steel-edge)" />
          <stop offset=".13" stopColor="var(--sync-steel-mid)" />
          <stop offset=".29" stopColor="var(--sync-steel-light)" />
          <stop offset=".51" stopColor="var(--sync-steel-mid)" />
          <stop offset=".73" stopColor="var(--sync-steel-soft)" />
          <stop offset="1" stopColor="var(--sync-steel-edge)" />
        </linearGradient>
        <linearGradient
          id={`${id}-lid`}
          x1="35"
          y1="8"
          x2="76"
          y2="37"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--sync-lid-light)" />
          <stop offset="1" stopColor="var(--sync-lid-shade)" />
        </linearGradient>
        <linearGradient
          id={`${id}-bevel`}
          x1="56"
          y1="4"
          x2="56"
          y2="43"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--sync-steel-edge)" />
          <stop offset=".13" stopColor="var(--sync-rim-light)" />
          <stop offset=".56" stopColor="var(--sync-steel-mid)" />
          <stop offset=".88" stopColor="var(--sync-rim-light)" />
          <stop offset="1" stopColor="var(--sync-rim-shade)" />
        </linearGradient>
        <linearGradient
          id={`${id}-green`}
          x1="10"
          y1="0"
          x2="102"
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#124D43" />
          <stop offset=".24" stopColor="#248A53" />
          <stop offset=".48" stopColor="var(--sync-green-light)" />
          <stop offset=".75" stopColor="#217B49" />
          <stop offset="1" stopColor="#0D4C3D" />
        </linearGradient>
        <linearGradient
          id={`${id}-engraving`}
          x1="45"
          y1="70"
          x2="67"
          y2="88"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#237A53" />
          <stop offset="1" stopColor="#12573F" />
        </linearGradient>
        <clipPath id={`${id}-central-face`}>
          <path d={face(8, 50, 72, 48)} />
        </clipPath>
      </defs>

      {/* Núcleo retraído: sólo es visible en las dos juntas entre los cuerpos. */}
      <path d={face(10, 22, 99, 46)} fill={paint('green')} />

      {/* Los reflejos y la oclusión están contenidos en el propio metal. */}
      {[
        { left: 10, top: 78, bottom: 99, radius: 46 },
        { left: 8, top: 50, bottom: 72, radius: 48 },
        { left: 6, top: 22, bottom: 44, radius: 50 },
      ].map(({ left, top, bottom, radius }) => (
        <g key={top}>
          <path
            d={face(left, top, bottom, radius)}
            fill={paint('steel')}
            stroke="var(--sync-outline)"
            strokeWidth=".65"
          />
          <path
            d={lowerArc(left + 0.7, bottom - 1.8, radius - 0.7)}
            fill="none"
            stroke="var(--sync-rim-light)"
            strokeWidth=".85"
          />
          <path
            d={lowerArc(left + 0.3, bottom, radius - 0.3)}
            fill="none"
            stroke="var(--sync-rim-shade)"
            strokeWidth="1.1"
          />
        </g>
      ))}

      {/* Tapa maciza con doble bisel; no hay una placa o fondo detrás del cilindro. */}
      <ellipse
        cx="56"
        cy="22"
        rx="50"
        ry="17"
        fill={paint('bevel')}
        stroke="var(--sync-outline)"
        strokeWidth=".65"
      />
      <ellipse cx="56" cy="21.4" rx="44.5" ry="14.6" fill="var(--sync-rim-shade)" />
      <ellipse
        cx="56"
        cy="20.8"
        rx="42.8"
        ry="13.8"
        fill={paint('lid')}
        stroke="var(--sync-rim-light)"
        strokeWidth=".65"
      />
      <path
        d="M10.8 18.1C16.8 10.1 34.6 5.9 56 5.9C73.5 5.9 89.2 9.3 97.4 14.8"
        fill="none"
        stroke="var(--sync-rim-light)"
        strokeWidth=".7"
        strokeLinecap="round"
      />
      <path
        d="M12.4 26.5C20.3 33.6 36.7 37.6 56 37.6C75.3 37.6 91.7 33.6 99.6 26.5"
        fill="none"
        stroke="var(--sync-rim-light)"
        strokeWidth=".6"
      />

      {/* Marca incisa en la cara del segundo cuerpo, sin medallón ni sombra exterior. */}
      <g clipPath={paint('central-face')}>
        <g
          transform="translate(0 20.05) scale(1 .75)"
          fill="none"
          stroke="var(--sync-engraving-light)"
          strokeWidth=".9"
        >
          {mark.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        <g
          transform="translate(0 19.5) scale(1 .75)"
          fill={paint('engraving')}
          stroke="#165C42"
          strokeWidth=".25"
          strokeLinejoin="round"
        >
          {mark.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      </g>
    </svg>
  );
}
