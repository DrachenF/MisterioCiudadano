import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../firebase';
import { recordRoleAction, setVote, submitClueSelection } from '../hooks/useRoom';

function buildPrompt(player) {
  switch (player.role) {
    case 'asesino':
      return `${player.name} eres asesino elige una opcion:`;
    case 'guardian':
      return `${player.name} eres guardian elige una opcion:`;
    case 'doctor':
      return `${player.name} eres Doctor elige una opcion:`;
    case 'policia':
      return `${player.name} eres policia elige una opcion:`;
    case 'detective':
      return `${player.name} eres detective elige una opcion:`;
    case 'loco':
      return `${player.name} eres loco elige una opcion:`;
    default:
      return `${player.name} eres ciudadano elige una opcion:`;
  }
}

export default function RoleActions({ room, players, currentPlayer }) {
  const [selected, setSelected] = useState(null);
  const [clueChoice, setClueChoice] = useState(null);
  const [truthChoice, setTruthChoice] = useState(null);
  const [ballots, setBallots] = useState([]);
  const [showPhrase, setShowPhrase] = useState(false);

  useEffect(() => {
    if (!room?.code) return undefined;
    const roundKey = `round-${room.roundIndex}`;
    const ref = collection(db, 'rooms', room.code, 'votes', roundKey, 'ballots');
    const unsub = onSnapshot(ref, (snap) => setBallots(snap.docs.map((d) => d.data())));
    return () => unsub();
  }, [room?.code, room?.roundIndex]);

  useEffect(() => {
    setSelected(null);
    setClueChoice(null);
    setTruthChoice(null);
  }, [room.phase, room.roundIndex]);

  useEffect(() => {
    if (currentPlayer?.role === 'loco' && clueChoice) {
      setTruthChoice('mentira');
    }
  }, [clueChoice, currentPlayer?.role]);

  const alivePlayers = useMemo(() => players.filter((p) => p.alive), [players]);

  const hasSubmittedRole = useMemo(() => {
    if (!room || !currentPlayer) return false;
    const pending = room.pending || {};
    switch (currentPlayer.role) {
      case 'asesino':
        return Boolean(pending.killersTargets?.[currentPlayer.playerId]);
      case 'guardian':
        return Boolean(pending.protectTargetId);
      case 'doctor':
        return Boolean(pending.doctorTargetId);
      case 'policia':
        return typeof pending.policeTargetId !== 'undefined' && pending.policeTargetId !== undefined;
      case 'detective':
        return Boolean(pending.detectiveTargetId);
      default:
        return true;
    }
  }, [currentPlayer, room]);

  const hasSubmittedClue = useMemo(
    () => Boolean(currentPlayer?.selectedClue && currentPlayer?.truthOrLie),
    [currentPlayer?.selectedClue, currentPlayer?.truthOrLie],
  );

  const hasVoted = useMemo(
    () => ballots.some((b) => b.voterId === currentPlayer?.playerId),
    [ballots, currentPlayer?.playerId],
  );

  const targetList = useMemo(() => {
    if (!currentPlayer) return [];
    switch (currentPlayer.role) {
      case 'asesino':
        return alivePlayers.filter((p) => p.playerId !== currentPlayer.playerId && p.role !== 'asesino');
      case 'guardian':
        return alivePlayers.filter((p) => p.playerId !== currentPlayer.lastProtectedTargetId);
      case 'doctor':
        return alivePlayers.filter(
          (p) => p.playerId !== currentPlayer.playerId && p.playerId !== currentPlayer.lastDoctorTargetId,
        );
      case 'policia':
        return [{ playerId: 'none', name: 'Nadie', avatarIndex: 1 }, ...alivePlayers];
      case 'detective':
        return alivePlayers.filter((p) => p.playerId !== currentPlayer.playerId);
      case 'loco':
      case 'ciudadano':
      default:
        return [currentPlayer];
    }
  }, [alivePlayers, currentPlayer]);

  const handleSubmitRole = async () => {
    if (!room || !currentPlayer || selected === null) return;
    await recordRoleAction(room.code, currentPlayer, selected);
  };

  const handleClueSubmit = async () => {
    if (!clueChoice || !truthChoice) return;
    await submitClueSelection(room.code, currentPlayer.playerId, clueChoice, truthChoice, room.clue?.options || []);
  };

  const handleVote = async (targetId) => {
    await setVote(room.code, `round-${room.roundIndex}`, currentPlayer.playerId, targetId, currentPlayer.name);
  };

  const detectiveTarget = room?.pending?.detectiveTargetId
    ? players.find((p) => p.playerId === room.pending.detectiveTargetId)
    : null;

  const detectiveResult = useMemo(() => {
    if (!detectiveTarget) return null;
    if (!detectiveTarget.truthOrLie) return 'El investigador está trabajando.';
    return `${detectiveTarget.name} dijo ${detectiveTarget.truthOrLie.toUpperCase()}`;
  }, [detectiveTarget]);

  const killerTruths = useMemo(
    () =>
      players
        .filter((p) => p.role === 'asesino' && p.selectedClue)
        .map((p) => `${p.name} escogió ${p.selectedClue} (${p.truthOrLie || '---'})`),
    [players],
  );

  return (
    <div className="role-section">
      <div style={{ fontWeight: 800 }}>{buildPrompt(currentPlayer || { role: 'ciudadano', name: 'Jugador' })}</div>
      {currentPlayer?.role === 'asesino' &&
        players.filter((p) => p.role === 'asesino').length >= 2 && (
          <div className="badge" style={{ marginTop: 6 }}>
            Aliados: {players.filter((p) => p.role === 'asesino' && p.playerId !== currentPlayer.playerId).map((p) => p.name).join(', ') || 'ninguno'}
          </div>
        )}
      {room.phase === 'role' && (
        <div className="actions-grid" style={{ marginTop: 10 }}>
          {targetList.map((p) => (
            <button
              type="button"
              key={p.playerId}
              className="secondary-btn"
              onClick={() => setSelected(p.playerId)}
              disabled={hasSubmittedRole}
              style={{
                borderColor: selected === p.playerId ? '#d62828' : '#111',
              }}
            >
              {p.name}
            </button>
          ))}
          <button
            type="button"
            className="primary-btn"
            onClick={handleSubmitRole}
            style={{ gridColumn: '1/-1' }}
            disabled={hasSubmittedRole || selected === null}
          >
            Confirmar elección
          </button>
          {hasSubmittedRole && <div className="badge">Esperando a los demás…</div>}
        </div>
      )}
      {(room.phase === 'clue' || room.phase === 'preclue') && room.clue && (
        <div style={{ marginTop: 12 }}>
          <div className="badge">Categoría: {room.clue.category}</div>
          <div className="actions-grid" style={{ marginTop: 10 }}>
            {room.clue.options.map((opt) => (
              <button
                key={opt}
                type="button"
                className="secondary-btn"
                onClick={() => setClueChoice(opt)}
                disabled={hasSubmittedClue}
                style={{ borderColor: clueChoice === opt ? '#d62828' : '#111' }}
              >
                {opt}
              </button>
            ))}
          </div>
          {clueChoice && (
            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setTruthChoice('verdad')}
                disabled={hasSubmittedClue || currentPlayer.role === 'loco'}
                style={{ borderColor: truthChoice === 'verdad' ? '#d62828' : '#111' }}
              >
                Verdad
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setTruthChoice('mentira')}
                disabled={hasSubmittedClue}
                style={{ borderColor: truthChoice === 'mentira' ? '#d62828' : '#111' }}
              >
                Mentira
              </button>
            </div>
          )}
          <button
            type="button"
            className="primary-btn"
            onClick={handleClueSubmit}
            style={{ marginTop: 10 }}
            disabled={hasSubmittedClue || !clueChoice || (!truthChoice && currentPlayer.role !== 'loco')}
          >
            Enviar pista
          </button>
          {hasSubmittedClue && <div className="badge">Esperando a los demás…</div>}

          <div className="section-title" style={{ marginTop: 12 }}>
            Pistas reveladas
          </div>
          <div className="actions-grid">
            {players.map((p) => (
              <div key={p.playerId} className="vote-card">
                <div style={{ fontWeight: 700 }}>{p.name}</div>
                <div>{p.shownClue || 'Pendiente'}</div>
              </div>
            ))}
          </div>
          {killerTruths.length > 0 && (
            <div className="badge" style={{ marginTop: 10 }}>
              {killerTruths.join(' • ')}
            </div>
          )}
          {currentPlayer.role === 'detective' && detectiveResult && (
            <div className="badge" style={{ marginTop: 10 }}>
              {detectiveResult}
            </div>
          )}
          {detectiveTarget && detectiveTarget.playerId === currentPlayer.playerId && (
            <div className="badge" style={{ marginTop: 10 }}>
              El detective te investigó
            </div>
          )}
        </div>
      )}
      {room.phase === 'vote' && (
        <div className="actions-grid" style={{ marginTop: 10 }}>
          {alivePlayers.map((p) => (
            <button
              key={p.playerId}
              type="button"
              className="secondary-btn"
              onClick={() => handleVote(p.playerId)}
              disabled={hasVoted || !currentPlayer.alive}
            >
              Votar {p.name}
            </button>
          ))}
          <button
            type="button"
            className="secondary-btn"
            onClick={() => handleVote('skip')}
            disabled={hasVoted || !currentPlayer.alive}
          >
            SKIP
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setShowPhrase(true);
              setTimeout(() => setShowPhrase(false), 3000);
            }}
          >
            FRASES
          </button>
          {showPhrase && <div className="badge">Soy inocente • Sospecho de X • X es asesino • Estoy loco</div>}
          <div style={{ gridColumn: '1/-1' }}>
            {room.settings.votePrivacy === 'public' ? (
              <div className="actions-grid">
                {ballots.map((b) => {
                  const target = players.find((p) => p.playerId === b.targetId);
                  return (
                    <div key={b.voterId} className="vote-card">
                      {b.voterName} votó por {target ? target.name : 'skip'}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="badge">
                Votos recibidos: {ballots.length} / {alivePlayers.length}
              </div>
            )}
          </div>
          {hasVoted && <div className="badge" style={{ gridColumn: '1/-1' }}>Esperando a los demás…</div>}
        </div>
      )}
      {room.lastEvents?.length > 0 && (
        <div className="actions-grid" style={{ marginTop: 12 }}>
          {room.lastEvents.map((ev, idx) => (
            <div key={ev + idx} className="vote-card">
              {ev}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
