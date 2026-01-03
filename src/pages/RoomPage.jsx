import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import AvatarSelector from '../components/AvatarSelector';
import PlayerList from '../components/PlayerList';
import RoleActions from '../components/RoleActions';
import useLocalPlayer from '../hooks/useLocalPlayer';
import {
  handleHostFailover,
  joinRoom,
  kickPlayer,
  progressPhase,
  startGame,
  transferHost,
  updateSettings,
  useRoom,
} from '../hooks/useRoom';
import { getRoleCounts } from '../utils/gameLogic';

export default function RoomPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useLocalPlayer();
  const { room, players } = useRoom(code);
  const [name, setName] = useState(session?.name || '');
  const [avatarIndex, setAvatarIndex] = useState(session?.avatarIndex || 1);

  const currentPlayer = useMemo(() => players.find((p) => p.playerId === session?.playerId), [players, session]);

  useEffect(() => {
    if (room && session?.playerId) {
      handleHostFailover(room.code, players);
    }
  }, [room, session, players]);

  const reconnectIfNeeded = async () => {
    if (!session?.playerId || !name) return;
    await joinRoom({ code, name, avatarIndex, existingId: session.playerId });
  };

  useEffect(() => {
    reconnectIfNeeded();
  }, []);

  const handleStartGame = async () => {
    await startGame(code, players);
  };

  const handleKick = async (id) => {
    await kickPlayer(code, id);
  };

  const handleTransfer = async (id) => {
    await transferHost(code, id);
  };

  const handleSettingsChange = async (field, value) => {
    if (!room) return;
    const newSettings = { ...room.settings, [field]: value };
    await updateSettings(code, newSettings);
  };

  const roleCounts = useMemo(() => (room ? getRoleCounts(room.playersCount || players.length || 0) : null), [room, players]);

  if (!room) return <div className="container">Cargando sala...</div>;

  return (
    <div className="container" style={{ display: 'grid', gap: 16, paddingBottom: 48 }}>
      <button type="button" onClick={() => navigate('/')} className="secondary-btn" style={{ width: 180 }}>
        Salir al inicio
      </button>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 900, fontSize: '1.4rem' }}>Sala {room.code}</div>
            <div className="badge">Fase: {room.phase}</div>
            <div className="badge">Estado: {room.status}</div>
          </div>
          {room.status === 'lobby' && (
            <div style={{ display: 'flex', gap: 8 }}>
              {currentPlayer?.isHost && (
                <button type="button" className="primary-btn" onClick={handleStartGame} style={{ width: 200 }}>
                  Iniciar partida
                </button>
              )}
            </div>
          )}
        </div>

        {room.status === 'lobby' && (
          <div style={{ display: 'grid', gap: 16, marginTop: 10 }}>
            <div>
              <div className="section-title">Tus datos</div>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
              <AvatarSelector value={avatarIndex} onChange={setAvatarIndex} />
              <button type="button" className="secondary-btn" style={{ marginTop: 8 }} onClick={reconnectIfNeeded}>
                Guardar nombre y avatar
              </button>
            </div>
            <div>
              <div className="section-title">Configuración (host)</div>
              <div className="flex flex-wrap">
                <div>
                  <label>Duración de voto</label>
                  <select
                    className="input"
                    value={room.settings.voteDurationSec}
                    onChange={(e) => handleSettingsChange('voteDurationSec', Number(e.target.value))}
                    disabled={!currentPlayer?.isHost}
                  >
                    {[30, 60, 120, 180, 240, 300].map((v) => (
                      <option key={v} value={v}>
                        {v}s
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Voto</label>
                  <select
                    className="input"
                    value={room.settings.votePrivacy}
                    onChange={(e) => handleSettingsChange('votePrivacy', e.target.value)}
                    disabled={!currentPlayer?.isHost}
                  >
                    <option value="anonymous">anonymous</option>
                    <option value="public">public</option>
                  </select>
                </div>
                <div>
                  <label>Reveal role</label>
                  <select
                    className="input"
                    value={room.settings.revealRoleOnElimination}
                    onChange={(e) => handleSettingsChange('revealRoleOnElimination', e.target.value === 'true')}
                    disabled={!currentPlayer?.isHost}
                  >
                    <option value="true">true</option>
                    <option value="false">false</option>
                  </select>
                </div>
                <div>
                  <label>Arresto policía</label>
                  <select
                    className="input"
                    value={room.settings.policeArrestPrivacy}
                    onChange={(e) => handleSettingsChange('policeArrestPrivacy', e.target.value)}
                    disabled={!currentPlayer?.isHost}
                  >
                    <option value="anonymous">anonymous</option>
                    <option value="public">public</option>
                  </select>
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="section-title">Extras habilitados</div>
                <div className="flex flex-wrap">
                  {['policia', 'guardian', 'detective', 'doctor', 'loco'].map((role) => (
                    <label key={role} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={room.settings.enabledExtras.includes(role)}
                        disabled={!currentPlayer?.isHost}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...room.settings.enabledExtras, role]
                            : room.settings.enabledExtras.filter((r) => r !== role);
                          handleSettingsChange('enabledExtras', next.length ? next : [role]);
                        }}
                      />
                      {role}
                    </label>
                  ))}
                </div>
              </div>
              {roleCounts && (
                <div className="badge" style={{ marginTop: 10 }}>
                  Balance estimado asesinos {roleCounts.asesinos} • extras {roleCounts.extras} • ciudadanos {roleCounts.ciudadanos}
                </div>
              )}
            </div>
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <div className="section-title">Jugadores</div>
          <PlayerList players={players} currentId={session?.playerId} />
          {currentPlayer?.isHost && (
            <div className="actions-grid" style={{ marginTop: 10 }}>
              {players.map((p) => (
                <div key={p.playerId} className="vote-card">
                  <div style={{ fontWeight: 800 }}>{p.name}</div>
                  <div className="flex">
                    <button type="button" className="secondary-btn" onClick={() => handleKick(p.playerId)} disabled={p.playerId === currentPlayer.playerId}>
                      Expulsar
                    </button>
                    {!p.isHost && (
                      <button type="button" className="secondary-btn" onClick={() => handleTransfer(p.playerId)}>
                        Pasar host
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {room.status === 'playing' && currentPlayer && (
        <div className="card">
          <div className="section-title">Acciones de ronda</div>
          <RoleActions room={room} players={players} currentPlayer={currentPlayer} />
          {currentPlayer.isHost && (
            <button type="button" className="primary-btn" style={{ marginTop: 16 }} onClick={() => progressPhase(code)}>
              Avanzar fase
            </button>
          )}
        </div>
      )}

      {room.status === 'ended' && (
        <div className="card">
          <div className="section-title">Fin de la partida</div>
          <div className="badge" style={{ fontSize: '1.2rem' }}>
            {room.winner ? `GANAN LOS ${room.winner.toUpperCase()}` : 'Partida terminada'}
          </div>
          <div className="actions-grid" style={{ marginTop: 12 }}>
            {players.map((p) => (
              <div key={p.playerId} className="vote-card">
                <div>{p.name}</div>
                <div>{p.role}</div>
              </div>
            ))}
          </div>
          <button type="button" className="primary-btn" style={{ marginTop: 12 }} onClick={() => navigate('/')}>Volver</button>
        </div>
      )}
    </div>
  );
}
