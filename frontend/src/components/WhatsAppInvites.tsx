import { useCallback, useEffect, useRef, useState } from 'react';

const endpoint = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001') + '/whatsapp';

interface Preferences {
  lastFour: string | null;
  friends: { id: string; name: string }[];
}

export default function WhatsAppInvites({ token }: { token: string }) {
  const [settings, setSettings] = useState<Preferences | null>(null);
  const [url, setUrl] = useState('');
  const [myCode, setMyCode] = useState('');
  const [friendCode, setFriendCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const version = useRef(0);
  const friendCount = useRef(0);

  const request = useCallback(async (path = '', method = 'GET', data?: Record<string, string>) => {
    const response = await fetch(endpoint + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: data && JSON.stringify(data),
    });
    if (response.status === 401) throw new Error('Sign in again to manage invitations.');
    if (response.status === 429) throw new Error('Wait a minute before trying again.');
    if (response.status === 400) throw new Error('Check the code and make sure you each have fewer than four paired friends.');
    if (!response.ok) throw new Error('Could not update invitations. Please try again.');
    return response.status === 204 ? null : response.json();
  }, [token]);

  const refresh = useCallback(async () => {
    const current = ++version.current;
    const next: Preferences = await request();
    if (current !== version.current) return;
    setSettings(next);
    if (next.lastFour) setUrl('');
    if (!next.lastFour || next.friends.length > friendCount.current) setMyCode('');
    friendCount.current = next.friends.length;
  }, [request]);

  useEffect(() => {
    const check = () => refresh().catch(() => setError('Could not check invitations. Try refreshing.'));
    void check();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [refresh]);

  useEffect(() => {
    if (!url && !myCode) return;
    const poll = setInterval(() => {
      if (!document.hidden) void refresh().catch(() => {});
    }, 5000);
    const expire = setTimeout(() => {
      setUrl('');
      setMyCode('');
      setError('Code expired. Please make a new one.');
    }, 600_000);
    return () => { clearInterval(poll); clearTimeout(expire); };
  }, [url, myCode, refresh]);

  const change = async (path: string, method = 'POST', data?: Record<string, string>) => {
    setBusy(true);
    setError('');
    try {
      const result = await request(path, method, data);
      if (method === 'GET') setSettings(result);
      else if (result?.url) setUrl(result.url);
      else if (result?.code) setMyCode(result.code);
      else {
        setFriendCode('');
        if (path !== '/pair' || method === 'POST') setMyCode('');
        setUrl('');
        await refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const friends = settings?.friends ?? [];
  return (
    <details className="lp-whatsapp">
      <summary>WhatsApp invites · {friends.length ? friends.map(f => f.name).join(', ') : 'Off'}</summary>
      <p>When you create a room, every paired friend gets the join link. You’ll get theirs too.</p>
      {!settings ? (
        <button className="lp-signout" disabled={busy} onClick={() => change('', 'GET')}>Check settings</button>
      ) : !settings.lastFour ? (
        <>
          <p>Send a verification message from your own WhatsApp. Your number stays private from other players.</p>
          {url ? (
            <>
              <a href={url} target="_blank" rel="noreferrer">Open WhatsApp and send the message ↗</a>
              <p role="status">Waiting for your message. The link expires in 10 minutes. Don’t share it.</p>
              <button className="lp-signout" disabled={busy} onClick={() => change('/code', 'DELETE')}>Cancel</button>
            </>
          ) : (
            <button className="ui-btn ui-btn-secondary" disabled={busy} onClick={() => change('/link')}>Link WhatsApp</button>
          )}
        </>
      ) : (
        <>
          <div className="lp-wa-row">
            <span>Linked · •••• {settings.lastFour}</span>
            <button className="lp-signout" disabled={busy} onClick={() => {
              if (!friends.length || window.confirm('Unlink WhatsApp and remove all paired friends?')) {
                void change('', 'DELETE');
              }
            }}>Unlink WhatsApp</button>
          </div>
          {friends.map(friend => (
            <div className="lp-wa-row" key={friend.id}>
              <strong>{friend.name}</strong>
              <button className="lp-signout" disabled={busy} onClick={() => change('/pair', 'DELETE', { id: friend.id })}>Unpair</button>
            </div>
          ))}
          {friends.length < 4 && (
            <>
              <p>Pair with up to four friends. Share a private code with one friend or enter theirs below.</p>
              {myCode ? (
                <div className="lp-wa-row" role="status">
                  <span>One use · 10 min<br /><strong className="lp-code">{myCode}</strong></span>
                  <button className="lp-signout" disabled={busy} onClick={() => change('/code', 'DELETE')}>Cancel code</button>
                </div>
              ) : (
                <button className="lp-signout" disabled={busy} onClick={() => change('/code')}>Make a pairing code</button>
              )}
              <form className="lp-wa-row" onSubmit={e => {
                e.preventDefault();
                void change('/pair', 'POST', { code: friendCode });
              }}>
                <input className="lp-field" aria-label="Friend’s pairing code" value={friendCode}
                  onChange={e => setFriendCode(e.target.value)} placeholder="Friend’s pairing code" autoComplete="off" />
                <button className="ui-btn ui-btn-secondary" disabled={busy || !friendCode.trim()}>Pair</button>
              </form>
            </>
          )}
          <p>Reply STOP in WhatsApp to unlink and end all pairings.</p>
        </>
      )}
      {error && <p className="lp-error" role="alert">{error}</p>}
    </details>
  );
}
