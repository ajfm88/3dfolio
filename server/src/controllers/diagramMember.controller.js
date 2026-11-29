import mongoose from "mongoose";
import Diagram from "../models/diagram.model.js";
import User from "../models/user.model.js";
import { can } from "../lib/diagramAccess.js";
import {
  DIAGRAM_MEMBER_MESSAGES as MESSAGES,
  MAX_DIAGRAM_SEATS,
  MEMBER_WRITE_OPTIONS,
  membershipGuard,
  shapeDiagramInvite,
  shapeMemberList,
} from "../lib/diagramMembers.js";
import { loadDiagram } from "../lib/diagramStore.js";
import {
  findInvite,
  hasMember,
  idString,
  normalizeEmail,
  parseInviteBody,
  parseObjectId,
  parseRoleBody,
  seatsUsed,
} from "../lib/projectMembership.js";

// Every write below is one atomic update on a single Diagram document. The
// authorized read decides what to do; the write filter then repeats the
// authority it relied on (the owner, the caller as a member, or the exact
// invitation element) and the exact members/invites snapshot, so a request
// that lost a race matches nothing. A miss is never retried. It is classified
// by a fresh authorized read and answered with the specific error, or with
// the generic conflict.

function fail(res, status, message) {
  return res.status(status).json({ message });
}

const failLoad = (res, error) => fail(res, error.status, error.message);
const inviteNotFound = (res) => fail(res, 404, MESSAGES.inviteNotFound);
const memberNotFound = (res) => fail(res, 404, MESSAGES.memberNotFound);
const ownerOnly = (res) => fail(res, 403, MESSAGES.ownerOnly);
const conflict = (res) => fail(res, 400, MESSAGES.conflict);

// The members' stored emails, compared in application code because
// User.email is case-sensitive storage and a lowercase lookup could miss a
// mixed-case address. Only rows for this diagram's own member ids are read.
async function memberEmails(diagram) {
  const ids = (diagram.members || []).map((member) => member.user);
  if (ids.length === 0) return new Set();
  const users = await User.find({ _id: { $in: ids } }).select("_id email").lean();
  const emails = new Set();
  for (const user of users) {
    const email = normalizeEmail(user?.email);
    if (email) emails.add(email);
  }
  return emails;
}

// Semantic rules for a new invitation, in the documented order.
async function inviteProblem(diagram, myEmail, email) {
  if (email === myEmail) return MESSAGES.self;
  if ((await memberEmails(diagram)).has(email)) return MESSAGES.alreadyMember;
  const pending = (diagram.invites || []).some((invite) => normalizeEmail(invite?.email) === email);
  if (pending) return MESSAGES.alreadyInvited;
  if (seatsUsed(diagram) >= MAX_DIAGRAM_SEATS) return MESSAGES.full;
  return null;
}

export async function listMembers(req, res) {
  const loaded = await loadDiagram(req);
  if (loaded.error) return failLoad(res, loaded.error);
  const { diagram, role } = loaded;

  const ids = [diagram.owner, ...(diagram.members || []).map((member) => member.user)];
  const rows = await User.find({ _id: { $in: ids } }).select("_id fullName username email").lean();
  const usersById = new Map(rows.map((user) => [idString(user._id), user]));
  res.status(200).json(shapeMemberList({ diagram, role, usersById }));
}

export async function createInvite(req, res) {
  const loaded = await loadDiagram(req);
  if (loaded.error) return failLoad(res, loaded.error);
  if (!can(loaded.role, "manage")) return ownerOnly(res);

  const parsed = parseInviteBody(req.body);
  if (!parsed.ok) return fail(res, 400, parsed.message);
  const myEmail = normalizeEmail(req.user.email);
  if (!myEmail) return fail(res, 400, MESSAGES.accountEmail);

  const { diagram } = loaded;
  const { email, role } = parsed.value;
  const problem = await inviteProblem(diagram, myEmail, email);
  if (problem) return fail(res, 400, problem);

  const invite = {
    _id: new mongoose.Types.ObjectId(),
    email,
    role,
    invitedBy: req.user._id,
    createdAt: new Date(),
  };
  const saved = await Diagram.findOneAndUpdate(
    { _id: diagram._id, owner: req.user._id, ...membershipGuard(diagram) },
    { $push: { invites: invite } },
    MEMBER_WRITE_OPTIONS,
  ).lean();

  if (saved) {
    const stored = findInvite(saved, idString(invite._id));
    if (!stored) return conflict(res);
    return res.status(201).json({ invite: shapeDiagramInvite(stored) });
  }

  const again = await loadDiagram(req);
  if (again.error) return failLoad(res, again.error);
  if (!can(again.role, "manage")) return ownerOnly(res);
  const reason = await inviteProblem(again.diagram, myEmail, email);
  return fail(res, 400, reason ?? MESSAGES.conflict);
}

export async function revokeInvite(req, res) {
  const loaded = await loadDiagram(req);
  if (loaded.error) return failLoad(res, loaded.error);
  if (!can(loaded.role, "manage")) return ownerOnly(res);

  const inviteId = parseObjectId(req.params.inviteId);
  if (!inviteId || !findInvite(loaded.diagram, inviteId)) return inviteNotFound(res);

  const { diagram } = loaded;
  const saved = await Diagram.findOneAndUpdate(
    { _id: diagram._id, owner: req.user._id, ...membershipGuard(diagram) },
    { $pull: { invites: { _id: inviteId } } },
    MEMBER_WRITE_OPTIONS,
  ).lean();
  if (saved) return res.status(200).json({ message: "Invitation revoked" });

  const again = await loadDiagram(req);
  if (again.error) return failLoad(res, again.error);
  if (!can(again.role, "manage")) return ownerOnly(res);
  if (!findInvite(again.diagram, inviteId)) return inviteNotFound(res);
  return conflict(res);
}

export async function updateMemberRole(req, res) {
  const loaded = await loadDiagram(req);
  if (loaded.error) return failLoad(res, loaded.error);
  if (!can(loaded.role, "manage")) return ownerOnly(res);

  const targetId = parseObjectId(req.params.userId);
  if (!targetId) return memberNotFound(res);
  const parsed = parseRoleBody(req.body);
  if (!parsed.ok) return fail(res, 400, parsed.message);
  const { diagram } = loaded;
  if (idString(diagram.owner) === targetId) return fail(res, 400, MESSAGES.ownerRole);
  if (!hasMember(diagram, targetId)) return memberNotFound(res);

  const { role } = parsed.value;
  const saved = await Diagram.findOneAndUpdate(
    {
      _id: diagram._id,
      owner: req.user._id,
      "members.user": targetId,
      ...membershipGuard(diagram),
    },
    { $set: { "members.$[target].role": role } },
    { ...MEMBER_WRITE_OPTIONS, arrayFilters: [{ "target.user": new mongoose.Types.ObjectId(targetId) }] },
  ).lean();

  if (saved) {
    const member = (saved.members || []).find((item) => idString(item?.user) === targetId);
    if (!member) return conflict(res);
    return res.status(200).json({ member: { id: targetId, role: member.role } });
  }

  const again = await loadDiagram(req);
  if (again.error) return failLoad(res, again.error);
  if (!can(again.role, "manage")) return ownerOnly(res);
  if (!hasMember(again.diagram, targetId)) return memberNotFound(res);
  return conflict(res);
}

export async function removeMember(req, res) {
  const loaded = await loadDiagram(req);
  if (loaded.error) return failLoad(res, loaded.error);

  const me = idString(req.user._id);
  const targetId = parseObjectId(req.params.userId);
  const owner = can(loaded.role, "manage");

  // Only the owner may touch someone else. Any other member is told so before
  // the existence of the target is revealed.
  if (!owner && targetId !== me) return ownerOnly(res);
  if (!targetId) return memberNotFound(res);
  if (owner && targetId === me) return fail(res, 400, MESSAGES.ownerLeave);
  if (!hasMember(loaded.diagram, targetId)) return owner ? memberNotFound(res) : conflict(res);

  const { diagram } = loaded;
  const filter = owner
    ? { _id: diagram._id, owner: req.user._id, "members.user": targetId }
    : { _id: diagram._id, owner: { $ne: req.user._id }, "members.user": req.user._id };
  const saved = await Diagram.findOneAndUpdate(
    { ...filter, ...membershipGuard(diagram) },
    { $pull: { members: { user: targetId } } },
    MEMBER_WRITE_OPTIONS,
  ).lean();
  if (saved) return res.status(200).json({ message: owner ? "Member removed" : "Diagram left" });

  const again = await loadDiagram(req);
  if (again.error) return failLoad(res, again.error);
  if (owner) {
    if (!can(again.role, "manage")) return ownerOnly(res);
    if (!hasMember(again.diagram, targetId)) return memberNotFound(res);
  }
  return conflict(res);
}
