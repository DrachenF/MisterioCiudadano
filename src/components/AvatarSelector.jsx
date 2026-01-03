import './AvatarSelector.css';

const avatars = Array.from({ length: 30 }, (_, i) => i + 1);

export default function AvatarSelector({ value, onChange }) {
  return (
    <div className="avatar-grid">
      {avatars.map((idx) => (
        <button
          type="button"
          key={idx}
          className={`avatar-choice ${value === idx ? 'active' : ''}`}
          onClick={() => onChange(idx)}
        >
          <div className="avatar-fallback">{idx}</div>
          <span>#{idx}</span>
        </button>
      ))}
    </div>
  );
}
