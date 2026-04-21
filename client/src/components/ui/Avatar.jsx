export default function Avatar({ name = '?', color = '#5b8dee', size = 'md', online = false }) {
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

  return (
    <div
      className={`avatar ${size}`}
      style={{ background: `linear-gradient(135deg, ${color}, ${darken(color, 20)})` }}
      title={name}
    >
      {initials}
      {online && <span className="avatar-online-dot" />}
    </div>
  );
}

function darken(hex, amount) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, (num >> 16) - amount);
  const g = Math.max(0, ((num >> 8) & 0xff) - amount);
  const b = Math.max(0, (num & 0xff) - amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}
