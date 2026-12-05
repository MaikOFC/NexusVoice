import type { ServerDetails, ServerMember } from '@nexusvoice/shared';
import { Crown, Gamepad2, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../Avatar';
import { openProfileAt } from '../ProfileCard';

function MemberRow({
  member,
  server,
  isMe,
}: {
  member: ServerMember;
  server: ServerDetails;
  isMe: boolean;
}) {
  const myActivity = useAppStore((s) => s.gameActivity);
  const activity = isMe ? myActivity : member.activity;
  const isOnline = member.online || isMe;

  return (
    <li>
      <button
        type="button"
        onClick={(e) => openProfileAt(member.id, server.id, e)}
        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left transition duration-150 ease-out hover:bg-ink-750 ${
          isOnline ? '' : 'opacity-45'
        }`}
      >
        <Avatar
          url={member.avatarUrl}
          name={member.displayName}
          size={32}
          status={isOnline ? 'online' : 'offline'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-semibold text-fg">{member.displayName}</span>
            {member.id === server.ownerId && (
              <span title="Dono do servidor" className="inline-flex shrink-0 text-warn">
                <Crown size={12} aria-hidden="true" />
              </span>
            )}
            {member.isAdmin && (
              <span title="Administrador" className="inline-flex shrink-0 text-nexus-300">
                <ShieldCheck size={12} aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 truncate text-[11px] text-fg-muted">
            {activity && isOnline ? (
              <>
                <Gamepad2 size={12} className="shrink-0 text-aqua-400" aria-hidden="true" />
                <span className="truncate">Jogando {activity}</span>
              </>
            ) : (
              <span className="truncate">@{member.username}</span>
            )}
          </div>
        </div>
      </button>
    </li>
  );
}

export function MemberList({ server, className }: { server: ServerDetails; className?: string }) {
  const me = useAppStore((s) => s.me);
  const online = server.members.filter((m) => m.online || m.id === me?.id);
  const offline = server.members.filter((m) => !m.online && m.id !== me?.id);

  return (
    <aside
      aria-label="Membros"
      className={
        className ??
        'hidden w-[232px] shrink-0 overflow-y-auto rounded-2xl border border-line bg-ink-850 p-2 shadow-panel lg:block'
      }
    >
      <h3 className="px-2 pt-2 pb-1.5 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase tabular-nums">
        Online: {online.length}
      </h3>
      <ul className="mb-3 space-y-0.5">
        {online.map((member) => (
          <MemberRow key={member.id} member={member} server={server} isMe={member.id === me?.id} />
        ))}
      </ul>
      {offline.length > 0 && (
        <>
          <h3 className="px-2 pt-2 pb-1.5 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase tabular-nums">
            Offline: {offline.length}
          </h3>
          <ul className="space-y-0.5">
            {offline.map((member) => (
              <MemberRow key={member.id} member={member} server={server} isMe={false} />
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
