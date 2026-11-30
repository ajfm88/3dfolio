// 3dfolio-owned: display rules and text for cloud diagram members.
export const MAX_SEATS = 10;

export const MEMBER_TEXT = Object.freeze({
  button: "Members",
  title: "Members",
  owner: "Owner",
  editor: "Editor",
  viewer: "Viewer",
  you: "you",
  emailPlaceholder: "Email address",
  invite: "Invite",
  inviteNote:
    "The invited person gets access the next time they open File > Open in dbdesign, signed in with this email. No email is sent.",
  pending: "Pending invitations",
  noPending: "No pending invitations",
  revoke: "Revoke",
  remove: "Remove",
  removeConfirm: (name) => `Remove ${name} from this diagram? They lose access right away.`,
  leave: "Leave diagram",
  seats: (used) => `${used} of ${MAX_SEATS} seats used`,
  loadFailed: "Could not load the members of this diagram.",
  actionFailed: "That did not work. Please try again.",
  unknownUser: "Unknown user",
});

export function roleLabel(role) {
  if (role === "owner" || role === "editor" || role === "viewer") {
    return MEMBER_TEXT[role];
  }
  return "";
}

export function displayName(person) {
  return person.username || person.email || MEMBER_TEXT.unknownUser;
}

export function memberRows(data, myId) {
  const row = (person, isOwner) => ({
    id: person.id,
    name: displayName(person),
    email: person.email,
    role: isOwner ? "owner" : person.role,
    isOwner,
    isMe: myId != null && String(person.id) === String(myId),
    addedAt: isOwner ? null : person.addedAt,
  });
  return [row(data.owner, true), ...(data.members ?? []).map((member) => row(member, false))];
}

export function seatsUsed(data) {
  return (data.members?.length ?? 0) + (data.invites?.length ?? 0);
}

export function canManage(data) {
  return data.role === "owner";
}
