// 3dfolio-owned: cloud diagram membership and invitations dialog.
import { useCallback, useEffect, useState } from "react";
import { Banner, Button, Input, Modal, Popconfirm, Select, Spin } from "@douyinfe/semi-ui";
import { cloudApi } from "./client";
import { MESSAGES, serverMessage } from "./cloudCore";
import { MEMBER_TEXT, canManage, memberRows, roleLabel, seatsUsed } from "./members";

const roleOptions = ["editor", "viewer"].map((value) => ({
  value,
  label: roleLabel(value),
}));

export default function MembersModal({ diagramId, core, visible, onClose }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("editor");

  const fetchMembers = useCallback(
    () => Promise.all([cloudApi.listMembers(diagramId), core.currentUserId()]),
    [diagramId, core],
  );

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setBusy(true);
    setError("");
    fetchMembers()
      .then((members) => {
        if (active) setResult(members);
      })
      .catch((failure) => {
        if (active) setError(serverMessage(failure) ?? MEMBER_TEXT.loadFailed);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => { active = false; };
  }, [visible, fetchMembers]);

  async function change(action, { reload = true } = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(serverMessage(failure) ?? MEMBER_TEXT.actionFailed);
      setBusy(false);
      return;
    }
    try {
      if (reload) setResult(await fetchMembers());
    } catch (failure) {
      setError(serverMessage(failure) ?? MEMBER_TEXT.loadFailed);
    } finally {
      setBusy(false);
    }
  }

  const [data, myId] = result ?? [];
  const manages = data && canManage(data);

  return (
    <Modal
      title={MEMBER_TEXT.title}
      visible={visible}
      onCancel={onClose}
      footer={null}
      closable={!busy}
      closeOnEsc={!busy}
      maskClosable={false}
    >
      <div className="flex flex-col gap-3">
        {error && <Banner type="danger" description={error} closeIcon={null} />}
        {busy && <Spin />}
        {data && (
          <ul className="flex flex-col gap-2">
            {memberRows(data, myId).map((row) => (
              <li key={row.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1 break-words">
                  <div>{row.name}{row.isMe && ` (${MEMBER_TEXT.you})`}</div>
                  <div className="text-xs opacity-70">{row.email}</div>
                </div>
                {manages && !row.isOwner ? (
                  <>
                    <Select
                      value={row.role}
                      optionList={roleOptions}
                      disabled={busy}
                      onChange={(role) => change(() => cloudApi.setMemberRole(diagramId, row.id, role))}
                    />
                    <Popconfirm
                      title={MEMBER_TEXT.removeConfirm(row.name)}
                      disabled={busy}
                      onConfirm={() => change(() => cloudApi.removeMember(diagramId, row.id))}
                    >
                      <Button type="danger" disabled={busy}>{MEMBER_TEXT.remove}</Button>
                    </Popconfirm>
                  </>
                ) : (
                  <span>{roleLabel(row.role)}</span>
                )}
                {!manages && row.isMe && !row.isOwner && (
                  <Popconfirm
                    title={MESSAGES.leaveMessage}
                    disabled={busy}
                    onConfirm={() => change(async () => {
                      await core.leave(diagramId);
                      window.location.assign("/dbdesign/editor");
                    }, { reload: false })}
                  >
                    <Button type="danger" disabled={busy}>{MEMBER_TEXT.leave}</Button>
                  </Popconfirm>
                )}
              </li>
            ))}
          </ul>
        )}
        {manages && (
          <>
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!email.trim()) return;
                change(async () => {
                  await cloudApi.invite(diagramId, { email: email.trim(), role: inviteRole });
                  setEmail("");
                });
              }}
            >
              <Input
                value={email}
                onChange={setEmail}
                placeholder={MEMBER_TEXT.emailPlaceholder}
                aria-label={MEMBER_TEXT.emailPlaceholder}
                disabled={busy}
              />
              <Select
                value={inviteRole}
                onChange={setInviteRole}
                optionList={roleOptions}
                disabled={busy}
              />
              <Button htmlType="submit" disabled={busy || !email.trim()}>{MEMBER_TEXT.invite}</Button>
            </form>
            <p className="text-xs opacity-70">{MEMBER_TEXT.inviteNote}</p>
            <p>{MEMBER_TEXT.seats(seatsUsed(data))}</p>
            <h3 className="font-semibold">{MEMBER_TEXT.pending}</h3>
            {data.invites?.length ? (
              <ul className="flex flex-col gap-2">
                {data.invites.map((invite) => (
                  <li key={invite.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 break-words">{invite.email}</span>
                    <span>{roleLabel(invite.role)}</span>
                    <Button
                      disabled={busy}
                      onClick={() => change(() => cloudApi.revokeInvite(diagramId, invite.id))}
                    >
                      {MEMBER_TEXT.revoke}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs opacity-70">{MEMBER_TEXT.noPending}</p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
