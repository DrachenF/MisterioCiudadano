export default function PlayerList({ players, currentId }) {
  return (
    <ul className="list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
      {players.map((p) => (
        <li key={p.playerId} className="vote-card">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div className="player-avatar avatar-fallback">{p.avatarIndex}</div>
            <div>
              <div style={{ fontWeight: 800 }}>{p.name}</div>
              <div style={{ fontSize: 12, color: '#555' }}>
                {p.alive ? 'Vivo' : 'Eliminado'} {p.playerId === currentId ? '• Tú' : ''}
              </div>
              {p.isHost && <div className="badge">Host</div>}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
