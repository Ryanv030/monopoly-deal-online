import { useEffect, useState, type RefObject } from 'react';
import { TAUNTS, TAUNT_COOLDOWN_MS, type TauntId } from '../../../../shared/taunts';
import type { SocketEvents } from '../../../../shared/types';
import { useGameStore } from '../../store/gameStore';
import { loadTauntVoices, playTauntVoice, stopTauntVoice } from '../../utils/sound';

type Message = Parameters<SocketEvents['taunt']>[0];

export default function Taunts({ dialog }: { dialog: RefObject<HTMLDialogElement | null> }) {
  const socket = useGameStore(s => s.socket);
  const connected = useGameStore(s => s.connected);
  const players = useGameStore(s => s.gameState?.players);
  const me = useGameStore(s => s.playerId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [cooling, setCooling] = useState(false);

  useEffect(() => {
    if (!cooling) return;
    const timer = window.setTimeout(() => setCooling(false), TAUNT_COOLDOWN_MS);
    return () => window.clearTimeout(timer);
  }, [cooling]);

  useEffect(() => {
    if (!socket) return;
    void loadTauntVoices();
    const timers = new Set<number>();
    const receive = (message: Message) => {
      if (!TAUNTS.some(t => t.id === message.id)) return;
      setMessages(list => [...list.filter(item => item.playerId !== message.playerId).slice(-1), message]);
      const timer = window.setTimeout(() => {
        setMessages(list => list.filter(item => item !== message));
        timers.delete(timer);
      }, 3500);
      timers.add(timer);
      const player = useGameStore.getState().gameState?.players.find(p => p.id === message.playerId);
      if (player) void playTauntVoice(message.id, player.position);
    };
    socket.on('taunt', receive);
    return () => {
      socket.off('taunt', receive);
      stopTauntVoice();
      timers.forEach(timer => window.clearTimeout(timer));
    };
  }, [socket]);

  function send(id: TauntId) {
    if (cooling || !socket?.connected) return;
    socket.emit('send-taunt', id);
    dialog.current?.close();
    setCooling(true);
  }

  return (
    <>
      <dialog ref={dialog} className="ui-pane rt-taunts" aria-labelledby="taunt-title"
        onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation(); }}
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="rt-taunt-body">
          <div className="flex items-center justify-between">
            <h2 id="taunt-title" className="text-lg font-bold">Say it to the table</h2>
            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm"
              onClick={() => dialog.current?.close()}>Close</button>
          </div>
          <div className="rt-taunt-choices">
            {(['Jabs', 'Props'] as const).map(tone => (
              <section key={tone} data-tone={tone}>
                <h3 className="ui-eyebrow">{tone}</h3>
                {TAUNTS.filter(t => t.tone === tone).map(t => (
                  <button type="button" key={t.id} disabled={cooling || !connected}
                    onClick={() => send(t.id)}>{t.text}</button>
                ))}
              </section>
            ))}
          </div>
          {(!connected || cooling) && <p role="status" className="mt-2 text-sm">
            {connected ? 'Give it a few seconds…' : 'Waiting to reconnect…'}
          </p>}
        </div>
      </dialog>
      <div className="rt-taunt-feed" role="log" aria-label="Table talk">
        {messages.map(message => {
          const player = players?.find(p => p.id === message.playerId);
          const line = TAUNTS.find(t => t.id === message.id);
          return player && line && (
            <div key={player.id} className="ui-pane" data-tone={line.tone}>
              <strong>{player.id === me ? 'You' : player.name}</strong> {line.text}
            </div>
          );
        })}
      </div>
    </>
  );
}
