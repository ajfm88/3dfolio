import { idString, isoDate, normalizeEmail } from "./projectMembership.js";

// Pure helpers for diagram members and invitations (C4). No model, no I/O,
// no clock. Authorization stays in diagramAccess.js (roleOf and can).

export const MAX_DIAGRAM_SEATS = 10; // members plus pending invites; the owner is not a seat

// Membership changes are not edits of the diagram, so updatedAt (the
// lastModified drawDB shows) stays as it is.
export const MEMBER_WRITE_OPTIONS = Object.freeze({
  returnDocument: "after",
  runValidators: true,
  timestamps: false,
});

export const DIAGRAM_MEMBER_MESSAGES = Object.freeze({
  accountEmail: "Your account needs a valid email address",
  self: "You cannot invite yourself",
  alreadyMember: "This person is already a member",
  alreadyInvited: "This email is already invited",
  full: `A diagram can have at most ${MAX_DIAGRAM_SEATS} members and pending invites`,
  ownerRole: "The owner's role cannot be changed",
  ownerLeave: "The owner cannot leave the diagram",
  conflict: "Diagram members changed. Please try again.",
  inviteNotFound: "Invitation not found",
  memberNotFound: "Member not found",
  ownerOnly: "Only the owner can manage members",
});

function defined(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null) out[key] = value;
  }
  return out;
}

// Same element-by-element snapshot as snapshotGuard in projectMembership.js,
// with one difference. Diagrams saved before invitations existed have no
// invites field in MongoDB, and { $size: 0 } does not match a missing field,
// so an empty or missing array is matched by size 0 OR a missing field.
// Otherwise every invite on an older diagram would fail as a conflict.
function elementGuard(path, items, pick) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) {
    return [{ $or: [{ [path]: { $size: 0 } }, { [path]: { $exists: false } }] }];
  }
  return [
    { [path]: { $size: list.length } },
    { [path]: { $all: list.map((item) => ({ $elemMatch: pick(item) })) } },
  ];
}

export function membershipGuard(diagram) {
  return {
    $and: [
      ...elementGuard("members", diagram.members, (member) => defined({
        user: member.user,
        role: member.role,
        addedAt: member.addedAt,
      })),
      ...elementGuard("invites", diagram.invites, (invite) => defined({
        _id: invite._id,
        email: invite.email,
        role: invite.role,
        invitedBy: invite.invitedBy,
        createdAt: invite.createdAt,
      })),
    ],
  };
}

export function invitesFor(diagram, email) {
  if (!Array.isArray(diagram?.invites)) return [];
  return diagram.invites.filter((invite) => normalizeEmail(invite?.email) === email);
}

export function shapePerson(id, user) {
  return {
    id: idString(id),
    username: user?.fullName || user?.username || "",
    email: user?.email || "",
  };
}

export function shapeDiagramInvite(invite) {
  return {
    id: idString(invite._id),
    email: invite.email,
    role: invite.role,
    createdAt: isoDate(invite.createdAt),
  };
}

export function shapeMemberList({ diagram, role, usersById }) {
  const lookup = (id) => usersById.get(idString(id));
  return {
    diagramId: diagram.diagramId,
    role,
    owner: shapePerson(diagram.owner, lookup(diagram.owner)),
    members: (diagram.members || []).map((member) => ({
      ...shapePerson(member.user, lookup(member.user)),
      role: member.role,
      addedAt: isoDate(member.addedAt),
    })),
    invites: role === "owner" ? (diagram.invites || []).map(shapeDiagramInvite) : [],
  };
}
