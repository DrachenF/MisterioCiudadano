import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../firebase';
import { clueOptionsCount, determineWinners, pickRandomRoles } from '../utils/gameLogic';
import { COLOR_CLUES } from '../utils/clues';

const defaultSettings = {
  voteDurationSec: 60,
  votePrivacy: 'anonymous',
  revealRoleOnElimination: true,
  policeArrestPrivacy: 'anonymous',
  enabledExtras: ['policia', 'guardian', 'detective', 'doctor', 'loco'],
};

function buildClueOptions(aliveCount) {
  return COLOR_CLUES.sort(() => Math.random() - 0.5).slice(0, clueOptionsCount(aliveCount));
}

export async function createRoom({ name, avatarIndex }) {
  const code = Math.random().toString(36).substring(2, 6).toUpperCase();
  const roomRef = doc(db, 'rooms', code);
  const playerId = crypto.randomUUID();
  const roomData = {
    code,
    createdAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
    status: 'lobby',
    hostId: playerId,
    capacity: 30,
    startedPlayerCount: null,
    roundIndex: 0,
    phase: 'lobby',
    preCluesRemaining: 0,
    playersCount: 1,
    aliveCount: 1,
    killersCount: 0,
    extrasCount: 0,
    citizensCount: 1,
    settings: defaultSettings,
    clue: null,
    pending: null,
    lastEvents: [],
    preclueVote: false,
  };
  await setDoc(roomRef, roomData);
  const playerRef = doc(db, 'rooms', code, 'players', playerId);
  await setDoc(playerRef, {
    playerId,
    name,
    avatarIndex,
    joinedAt: serverTimestamp(),
    connected: true,
    alive: true,
    isHost: true,
    role: 'ciudadano',
    selectedClue: null,
    truthOrLie: null,
    shownClue: null,
    lastProtectedTargetId: null,
    lastDoctorTargetId: null,
  });
  return { code, playerId };
}

export async function findRandomRoom() {
  const roomsRef = collection(db, 'rooms');
  const q = query(roomsRef, where('status', '==', 'lobby'), where('playersCount', '<', 30), limit(1));
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  return snapshot.docs[0].id;
}

export async function joinRoom({ code, name, avatarIndex, existingId }) {
  const roomRef = doc(db, 'rooms', code);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) throw new Error('Sala no encontrada');
  const room = roomSnap.data();
  const playerId = existingId || crypto.randomUUID();
  const playerRef = doc(db, 'rooms', code, 'players', playerId);
  const playerSnap = await getDoc(playerRef);
  if (playerSnap.exists()) {
    await updateDoc(playerRef, { connected: true, name, avatarIndex });
    return { code, playerId };
  }
  if (room.status !== 'lobby') throw new Error('La sala ya está en juego');
  await setDoc(playerRef, {
    playerId,
    name,
    avatarIndex,
    joinedAt: serverTimestamp(),
    connected: true,
    alive: true,
    isHost: false,
    role: 'ciudadano',
    selectedClue: null,
    truthOrLie: null,
    shownClue: null,
    lastProtectedTargetId: null,
    lastDoctorTargetId: null,
  });
  await updateDoc(roomRef, {
    playersCount: (room.playersCount || 0) + 1,
    aliveCount: (room.aliveCount || 0) + 1,
    lastActiveAt: serverTimestamp(),
  });
  return { code, playerId };
}

export function useRoom(code) {
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);

  useEffect(() => {
    if (!code) return undefined;
    const roomRef = doc(db, 'rooms', code);
    const unsubRoom = onSnapshot(roomRef, (snap) => {
      if (snap.exists()) setRoom({ id: snap.id, ...snap.data() });
    });
    const playersRef = collection(db, 'rooms', code, 'players');
    const unsubPlayers = onSnapshot(playersRef, (snap) => {
      const list = snap.docs.map((d) => d.data());
      setPlayers(list);
    });
    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [code]);

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => (a.joinedAt?.seconds || 0) - (b.joinedAt?.seconds || 0)),
    [players],
  );

  return { room, players: sortedPlayers };
}

export async function kickPlayer(code, targetId) {
  const playerRef = doc(db, 'rooms', code, 'players', targetId);
  await deleteDoc(playerRef);
}

export async function transferHost(code, targetId) {
  const roomRef = doc(db, 'rooms', code);
  const snap = await getDoc(roomRef);
  const room = snap.exists() ? snap.data() : null;
  await updateDoc(roomRef, { hostId: targetId });
  const playerRef = doc(db, 'rooms', code, 'players', targetId);
  await updateDoc(playerRef, { isHost: true });
  if (room?.hostId && room.hostId !== targetId) {
    await updateDoc(doc(db, 'rooms', code, 'players', room.hostId), { isHost: false });
  }
}

export async function updateSettings(code, settings) {
  const roomRef = doc(db, 'rooms', code);
  await updateDoc(roomRef, { settings, lastActiveAt: serverTimestamp() });
}

export async function startGame(code, players) {
  const roomRef = doc(db, 'rooms', code);
  const roomSnap = await getDoc(roomRef);
  const room = roomSnap.exists() ? roomSnap.data() : null;
  const playerIds = players.map((p) => p.playerId);
  const enabledExtras = (room?.settings?.enabledExtras || defaultSettings.enabledExtras).length
    ? room.settings.enabledExtras
    : defaultSettings.enabledExtras;
  const roles = pickRandomRoles(playerIds, enabledExtras);
  const assignments = players.map((p) => ({ ...p, role: roles[p.playerId] }));
  const startedPlayerCount = players.length;
  const preCluesRemaining = startedPlayerCount === 3 ? 2 : startedPlayerCount === 4 ? 1 : 0;
  const initialPhase = preCluesRemaining > 0 ? 'preclue' : 'role';

  const clueOptions = buildClueOptions(startedPlayerCount);

  await updateDoc(roomRef, {
    startedPlayerCount,
    status: 'playing',
    roundIndex: 0,
    phase: initialPhase,
    preCluesRemaining,
    playersCount: startedPlayerCount,
    aliveCount: startedPlayerCount,
    killersCount: roles ? Object.values(roles).filter((r) => r === 'asesino').length : 0,
    extrasCount: Object.values(roles).filter((r) => r !== 'asesino' && r !== 'ciudadano').length,
    citizensCount: Object.values(roles).filter((r) => r === 'ciudadano').length,
    clue: { category: 'colors_emojis', options: clueOptions },
    pending: {
      policeTargetId: null,
      protectTargetId: null,
      killersTargets: {},
      doctorTargetId: null,
      detectiveTargetId: null,
    },
    preclueVote: initialPhase === 'preclue',
  });

  await Promise.all(
    assignments.map((p) =>
      updateDoc(doc(db, 'rooms', code, 'players', p.playerId), {
        role: roles[p.playerId],
        isHost: p.playerId === room?.hostId,
      }),
    ),
  );
}

export async function recordRoleAction(code, player, targetId) {
  const roomRef = doc(db, 'rooms', code);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) return;
  const room = roomSnap.data();
  const pending = room.pending || {};

  if (player.role === 'asesino') {
    pending.killersTargets = { ...(pending.killersTargets || {}), [player.playerId]: targetId };
  } else if (player.role === 'guardian') {
    pending.protectTargetId = targetId;
    await updateDoc(doc(db, 'rooms', code, 'players', player.playerId), {
      lastProtectedTargetId: targetId,
    });
  } else if (player.role === 'doctor') {
    pending.doctorTargetId = targetId;
    await updateDoc(doc(db, 'rooms', code, 'players', player.playerId), {
      lastDoctorTargetId: targetId,
    });
  } else if (player.role === 'policia') {
    pending.policeTargetId = targetId === 'none' ? null : targetId;
  } else if (player.role === 'detective') {
    pending.detectiveTargetId = targetId;
  }
  await updateDoc(roomRef, { pending });
}

export async function submitClueSelection(code, playerId, clue, truthOrLie, options = []) {
  const playerRef = doc(db, 'rooms', code, 'players', playerId);
  const actualTruth = truthOrLie === 'mentira' ? 'mentira' : 'verdad';
  const available = options && options.length ? options : [clue];
  let shownClue = clue;
  if (actualTruth === 'mentira') {
    const rest = available.filter((c) => c !== clue);
    if (rest.length === 1) {
      [shownClue] = rest;
    } else if (rest.length > 1) {
      shownClue = rest[Math.floor(Math.random() * rest.length)];
    }
  }
  await updateDoc(playerRef, { selectedClue: clue, truthOrLie: actualTruth, shownClue });
}

export async function setVote(code, roundKey, voterId, targetId, voterName) {
  const ballotRef = doc(db, 'rooms', code, 'votes', roundKey, 'ballots', voterId);
  await setDoc(ballotRef, {
    voterId,
    targetId,
    voterName,
    createdAt: serverTimestamp(),
  });
}

export async function progressPhase(code) {
  const roomRef = doc(db, 'rooms', code);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;
  const room = snap.data();
  const playersRef = collection(db, 'rooms', code, 'players');
  const playersSnap = await getDocs(playersRef);
  const players = playersSnap.docs.map((d) => d.data());
  const updates = { lastActiveAt: serverTimestamp() };
  const livePlayers = players.filter((p) => p.alive);

  if (room.phase === 'role') {
    updates.phase = 'resolve';
    await updateDoc(roomRef, updates);
    return;
  }

  if (room.phase === 'resolve') {
    const pending = room.pending || {};
    const events = [];
    const protectedId = pending.protectTargetId || null;
    const killersTargets = pending.killersTargets || {};
    const killedThisRound = new Set();
    let arrestedId = null;

    if (pending.policeTargetId) {
      const target = players.find((p) => p.playerId === pending.policeTargetId && p.alive);
      if (target) {
        arrestedId = target.playerId;
        await updateDoc(doc(db, 'rooms', code, 'players', target.playerId), { alive: false });
        events.push(
          room.settings.policeArrestPrivacy === 'public'
            ? `El policía arrestó a ${target.name}.`
            : 'El policía arrestó a alguien.',
        );
        if (room.settings.policeArrestPrivacy === 'public' && room.settings.revealRoleOnElimination) {
          events.push(`${target.name} era ${target.role}.`);
        }
      }
    }

    Object.values(killersTargets).forEach((targetId) => {
      const target = players.find((p) => p.playerId === targetId && p.alive);
      if (!target) return;
      if (protectedId && protectedId === targetId) {
        events.push(`${target.name} fue protegido.`);
      } else {
        killedThisRound.add(targetId);
        events.push(`${target.name} fue eliminado.`);
      }
    });

    if (pending.doctorTargetId && killedThisRound.has(pending.doctorTargetId)) {
      await updateDoc(doc(db, 'rooms', code, 'players', pending.doctorTargetId), { alive: true });
      events.push('Alguien revivió por el doctor.');
      killedThisRound.delete(pending.doctorTargetId);
    }

    await Promise.all(
      [...killedThisRound].map((id) => updateDoc(doc(db, 'rooms', code, 'players', id), { alive: false })),
    );

    const aliveCount = players.filter((p) => p.alive && !killedThisRound.has(p.playerId) && p.playerId !== arrestedId)
      .length;
    updates.aliveCount = aliveCount;
    updates.pending = {
      policeTargetId: null,
      protectTargetId: null,
      killersTargets: {},
      doctorTargetId: null,
      detectiveTargetId: pending.detectiveTargetId || null,
    };
    updates.lastEvents = events;
    updates.phase = 'clue';
    updates.clue = { category: 'colors_emojis', options: buildClueOptions(aliveCount) };
    await Promise.all(
      players.map((p) =>
        updateDoc(doc(db, 'rooms', code, 'players', p.playerId), {
          selectedClue: null,
          truthOrLie: null,
          shownClue: null,
        }),
      ),
    );
    await updateDoc(roomRef, updates);
    return;
  }

  if (room.phase === 'clue' || room.phase === 'preclue') {
    updates.phase = 'vote';
    updates.preclueVote = room.phase === 'preclue';
    await updateDoc(roomRef, updates);
    return;
  }

  if (room.phase === 'vote') {
    const roundKey = `round-${room.roundIndex}`;
    const ballotsSnap = await getDocs(collection(db, 'rooms', code, 'votes', roundKey, 'ballots'));
    const ballots = ballotsSnap.docs.map((d) => d.data());
    const aliveIds = new Set(livePlayers.map((p) => p.playerId));
    const tally = {};
    ballots.forEach((b) => {
      if (!aliveIds.has(b.voterId)) return;
      tally[b.targetId] = (tally[b.targetId] || 0) + 1;
    });
    const totalVotes = Object.values(tally).reduce((a, b) => a + b, 0);
    const entries = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    let eliminatedId = null;
    if (entries.length && entries[0][0] !== 'skip' && entries[0][1] > totalVotes / 2) {
      [eliminatedId] = entries[0];
    }
    const events = [];
    if (eliminatedId) {
      const target = players.find((p) => p.playerId === eliminatedId);
      if (target) {
        await updateDoc(doc(db, 'rooms', code, 'players', eliminatedId), { alive: false });
        events.push(`${target.name} fue eliminado.`);
        if (room.settings.revealRoleOnElimination) {
          events.push(`${target.name} era ${target.role}.`);
        }
      }
    } else {
      events.push('Nadie fue eliminado.');
    }

    const aliveAfter = players.filter((p) => p.alive && p.playerId !== eliminatedId).length;
    updates.aliveCount = eliminatedId ? aliveAfter : room.aliveCount;
    updates.lastEvents = events;
    updates.preclueVote = false;
    updates.pending = {
      policeTargetId: null,
      protectTargetId: null,
      killersTargets: {},
      doctorTargetId: null,
      detectiveTargetId: null,
    };

    const winner = determineWinners(room, players.map((p) => (p.playerId === eliminatedId ? { ...p, alive: false } : p)));
    updates.status = winner ? 'ended' : room.status;
    updates.winner = winner;
    if (winner) {
      updates.phase = 'ended';
    } else if (room.preCluesRemaining > 0 && room.roundIndex === 0) {
      const remaining = room.preclueVote ? room.preCluesRemaining - 1 : room.preCluesRemaining;
      updates.preCluesRemaining = remaining;
      updates.phase = remaining > 0 ? 'preclue' : 'role';
      updates.clue = { category: 'colors_emojis', options: buildClueOptions(aliveAfter || room.playersCount) };
    } else {
      updates.phase = 'role';
      updates.roundIndex = room.roundIndex + 1;
      updates.clue = { category: 'colors_emojis', options: buildClueOptions(aliveAfter || room.playersCount) };
    }
    await Promise.all(
      players.map((p) =>
        updateDoc(doc(db, 'rooms', code, 'players', p.playerId), {
          selectedClue: null,
          truthOrLie: null,
          shownClue: null,
        }),
      ),
    );
    await updateDoc(roomRef, updates);
  }
}

export async function handleHostFailover(code, players) {
  const roomRef = doc(db, 'rooms', code);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;
  const room = snap.data();
  const hostPlayer = players.find((p) => p.playerId === room.hostId);
  if (hostPlayer?.connected) return;
  const oldest = [...players]
    .filter((p) => p.connected)
    .sort((a, b) => (a.joinedAt?.seconds || 0) - (b.joinedAt?.seconds || 0))[0];
  if (oldest) {
    await updateDoc(roomRef, { hostId: oldest.playerId });
    await updateDoc(doc(db, 'rooms', code, 'players', oldest.playerId), { isHost: true });
  }
}
