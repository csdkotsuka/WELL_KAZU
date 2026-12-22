/**
 * 領収書用の朱色丸印（「大塚」電子印鑑）SVGコンポーネント。
 * 発行者名が変更された場合も先頭2文字（既定「大塚」）を縦組みで描画する。
 */
export function OtsukaSeal({
  name = '大塚',
  size = 68,
  className = '',
}: {
  name?: string;
  size?: number;
  className?: string;
}) {
  const clean = name.replace(/\s+/g, '');
  const chars = Array.from(clean.slice(0, 2) || '大塚');
  const topChar = chars[0] ?? '大';
  const bottomChar = chars[1] ?? '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${topChar}${bottomChar} 印`}
      className={`select-none ${className}`}
      style={{ transform: 'rotate(-2.5deg)' }}
    >
      {/* 外枠の朱色円（わずかに印肉感のある太さ） */}
      <circle
        cx="50"
        cy="50"
        r="44"
        fill="rgba(201, 42, 34, 0.03)"
        stroke="#c92a22"
        strokeWidth="4.6"
      />
      <circle
        cx="50"
        cy="50"
        r="39.5"
        fill="none"
        stroke="#c92a22"
        strokeWidth="0.9"
        strokeOpacity="0.45"
      />

      {/* 縦書き印影（古印体・明朝系の重厚な文字バランス） */}
      {bottomChar ? (
        <>
          <text
            x="50"
            y="43"
            textAnchor="middle"
            fill="#c92a22"
            fontSize="35"
            fontWeight="900"
            fontFamily='"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "MS PMincho", serif'
            transform="scale(1.04, 0.96) translate(-2, 1.5)"
          >
            {topChar}
          </text>
          <text
            x="50"
            y="82"
            textAnchor="middle"
            fill="#c92a22"
            fontSize="35"
            fontWeight="900"
            fontFamily='"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "MS PMincho", serif'
            transform="scale(1.04, 0.96) translate(-2, 1.5)"
          >
            {bottomChar}
          </text>
        </>
      ) : (
        <text
          x="50"
          y="65"
          textAnchor="middle"
          fill="#c92a22"
          fontSize="44"
          fontWeight="900"
          fontFamily='"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "MS PMincho", serif'
        >
          {topChar}
        </text>
      )}
    </svg>
  );
}
