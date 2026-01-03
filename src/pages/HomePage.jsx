import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AvatarSelector from '../components/AvatarSelector';
import useLocalPlayer, { saveLocalSession } from '../hooks/useLocalPlayer';
import { createRoom, findRandomRoom, joinRoom } from '../hooks/useRoom';

export default function HomePage() {
  const navigate = useNavigate();
  const [session, setSession] = useLocalPlayer();
  const [name, setName] = useState(session?.name || '');
  const [avatarIndex, setAvatarIndex] = useState(session?.avatarIndex || 1);
  const [codeToJoin, setCodeToJoin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const ensureName = () => name.trim().length >= 2;

  const handleCreate = async () => {
    if (!ensureName()) {
      setError('Escribe tu nombre para continuar');
      return;
    }
    setLoading(true);
    const { code, playerId } = await createRoom({ name, avatarIndex });
    saveLocalSession({ roomCode: code, playerId, name, avatarIndex });
    setSession({ roomCode: code, playerId, name, avatarIndex });
    navigate(`/room/${code}`);
  };

  const handleRandom = async () => {
    if (!ensureName()) {
      setError('Escribe tu nombre para continuar');
      return;
    }
    setLoading(true);
    let code = await findRandomRoom();
    if (!code) {
      const result = await createRoom({ name, avatarIndex });
      code = result.code;
      saveLocalSession({ roomCode: code, playerId: result.playerId, name, avatarIndex });
      setSession({ roomCode: code, playerId: result.playerId, name, avatarIndex });
      navigate(`/room/${code}`);
      setLoading(false);
      return;
    }
    const result = await joinRoom({ code, name, avatarIndex });
    saveLocalSession({ roomCode: code, playerId: result.playerId, name, avatarIndex });
    setSession({ roomCode: code, playerId: result.playerId, name, avatarIndex });
    navigate(`/room/${code}`);
    setLoading(false);
  };

  const handleJoinCode = async () => {
    if (!ensureName()) {
      setError('Escribe tu nombre para continuar');
      return;
    }
    if (!codeToJoin.trim()) {
      setError('Ingresa un código válido');
      return;
    }
    setLoading(true);
    const result = await joinRoom({ code: codeToJoin.trim().toUpperCase(), name, avatarIndex, existingId: session?.playerId });
    saveLocalSession({ roomCode: codeToJoin.trim().toUpperCase(), playerId: result.playerId, name, avatarIndex });
    setSession({ roomCode: codeToJoin.trim().toUpperCase(), playerId: result.playerId, name, avatarIndex });
    navigate(`/room/${codeToJoin.trim().toUpperCase()}`);
    setLoading(false);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div className="card" style={{ width: 'min(620px, 100%)' }}>
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ color: '#d62828', fontSize: '2rem', fontWeight: 800 }}>🎲 Juego Misterioso</div>
          <div style={{ color: '#111', fontWeight: 700 }}>Conviértete en ciudadano o asesino</div>
        </div>
        <div style={{ display: 'grid', gap: 14 }}>
          <input className="input" placeholder="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} />
          <div>
            <div className="section-title">Elige tu avatar</div>
            <AvatarSelector value={avatarIndex} onChange={setAvatarIndex} />
          </div>
          {error && <div style={{ color: '#d62828', fontWeight: 700 }}>{error}</div>}
          <button type="button" className="primary-btn" onClick={handleCreate} disabled={loading}>
            CREAR SALA
          </button>
          <button type="button" className="secondary-btn" onClick={handleRandom} disabled={loading}>
            UNIRSE A SALA ALEATORIA
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="Código"
              value={codeToJoin}
              onChange={(e) => setCodeToJoin(e.target.value)}
            />
            <button type="button" className="secondary-btn" style={{ width: 180 }} onClick={handleJoinCode} disabled={loading}>
              UNIRSE A SALA CON CÓDIGO
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
