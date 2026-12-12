import type { Socket } from 'socket.io-client';

type Probe = { id: string; token: string; offer: boolean };
type Signal = { id: string; candidate?: RTCIceCandidateInit; description?: RTCSessionDescriptionInit };

// Separate from the room mesh: no STUN/TURN, user data, room code or history here.
export function watchLocalPeers(socket: Socket) {
  const probes = new Map<string, { pc: RTCPeerConnection; pending: RTCIceCandidateInit[] }>();
  function end(id: string) {
    probes.get(id)?.pc.close();
    probes.delete(id);
  }
  function clear() {
    for (const id of probes.keys()) end(id);
  }
  async function describe(id: string, pc: RTCPeerConnection) {
    await pc.setLocalDescription();
    if (probes.has(id) && pc.localDescription) socket.emit('probeSignal', { id, description: pc.localDescription.toJSON() });
  }
  function start({ id, token, offer }: Probe) {
    const pc = new RTCPeerConnection({ iceServers: [] });
    probes.set(id, { pc, pending: [] });
    const channel = pc.createDataChannel('nearby', { negotiated: true, id: 0 });
    channel.onopen = () => channel.send(token);
    channel.onmessage = ({ data }) => {
      if (probes.has(id) && typeof data === 'string' && data.length === 36) socket.emit('probeSignal', { id, token: data });
    };
    pc.onicecandidate = ({ candidate }) => {
      if (probes.has(id) && candidate?.type === 'host') socket.emit('probeSignal', { id, candidate: candidate.toJSON() });
    };
    if (offer) void describe(id, pc).catch(() => end(id));
  }
  async function signal({ id, description, candidate }: Signal) {
    const probe = probes.get(id);
    if (!probe) return;
    const { pc, pending } = probe;
    try {
      if (description) {
        if (!['offer', 'answer'].includes(description.type) || /a=candidate:.* typ (?!host)/i.test(description.sdp || '')) return;
        await pc.setRemoteDescription(description);
        for (const ice of pending.splice(0)) await pc.addIceCandidate(ice);
        if (description.type === 'offer') await describe(id, pc);
      } else if (candidate && new RTCIceCandidate(candidate).type === 'host') {
        if (pc.remoteDescription) await pc.addIceCandidate(candidate);
        else if (pending.length < 32) pending.push(candidate);
      }
    } catch {
      end(id);
    }
  }
  socket.on('probe', start).on('probeSignal', signal).on('probeEnd', end).on('disconnect', clear);
  return clear;
}
