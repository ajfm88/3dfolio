import assert from "node:assert/strict";
import { describe, it } from "node:test";
import mongoose from "mongoose";
import {
  DIAGRAM_MEMBER_MESSAGES,
  MAX_DIAGRAM_SEATS,
  MEMBER_WRITE_OPTIONS,
  invitesFor,
  membershipGuard,
  shapeDiagramInvite,
  shapeMemberList,
  shapePerson,
} from "../src/lib/diagramMembers.js";

const id = () => new mongoose.Types.ObjectId();
const EMPTY = (path) => ({ $or: [{ [path]: { $size: 0 } }, { [path]: { $exists: false } }] });

describe("membershipGuard", () => {
  it("matches an empty or missing array by size 0 or a missing field", () => {
    assert.deepEqual(membershipGuard({ members: [], invites: [] }), {
      $and: [EMPTY("members"), EMPTY("invites")],
    });
    assert.deepEqual(membershipGuard({}), { $and: [EMPTY("members"), EMPTY("invites")] });
    assert.deepEqual(membershipGuard({ members: null }), { $and: [EMPTY("members"), EMPTY("invites")] });
  });

  it("matches a filled array by size and one $elemMatch per element, with exactly the listed fields", () => {
    const [u1, u2, inviter, inviteId] = [id(), id(), id(), id()];
    const addedAt = new Date("2026-11-20T00:00:00.000Z");
    const createdAt = new Date("2026-11-21T00:00:00.000Z");
    const guard = membershipGuard({
      _id: id(),
      owner: id(),
      content: "ignored",
      members: [
        { user: u1, role: "editor", addedAt, extra: "x" },
        { user: u2, role: "viewer", addedAt },
      ],
      invites: [{ _id: inviteId, email: "a@example.com", role: "viewer", invitedBy: inviter, createdAt, extra: 1 }],
    });
    assert.deepEqual(guard, {
      $and: [
        { members: { $size: 2 } },
        {
          members: {
            $all: [
              { $elemMatch: { user: u1, role: "editor", addedAt } },
              { $elemMatch: { user: u2, role: "viewer", addedAt } },
            ],
          },
        },
        { invites: { $size: 1 } },
        {
          invites: {
            $all: [{
              $elemMatch: { _id: inviteId, email: "a@example.com", role: "viewer", invitedBy: inviter, createdAt },
            }],
          },
        },
      ],
    });
  });

  it("leaves a null addedAt out of its $elemMatch", () => {
    const user = id();
    const guard = membershipGuard({ members: [{ user, role: "viewer", addedAt: null }], invites: [] });
    assert.deepEqual(guard.$and[1], { members: { $all: [{ $elemMatch: { user, role: "viewer" } }] } });
  });

  it("mixes a filled members array with a missing invites field", () => {
    const user = id();
    const guard = membershipGuard({ members: [{ user, role: "viewer" }] });
    assert.equal(guard.$and.length, 3);
    assert.deepEqual(guard.$and[2], EMPTY("invites"));
  });
});

describe("invitesFor", () => {
  it("matches case-insensitively through normalizeEmail", () => {
    const diagram = {
      invites: [
        { _id: id(), email: "Pat@Example.com " },
        { _id: id(), email: "other@example.com" },
        { _id: id(), email: "pat@example.com" },
        null,
      ],
    };
    assert.equal(invitesFor(diagram, "pat@example.com").length, 2);
    assert.equal(invitesFor(diagram, "nobody@example.com").length, 0);
  });

  it("treats a missing invites field as an empty list", () => {
    assert.deepEqual(invitesFor({}, "pat@example.com"), []);
    assert.deepEqual(invitesFor(null, "pat@example.com"), []);
  });
});

describe("diagram member shapes", () => {
  it("shapePerson reads fullName, then username, and tolerates a missing user", () => {
    const userId = id();
    assert.deepEqual(
      shapePerson(userId, { fullName: "Pat", username: "pat_h", email: "pat@example.com" }),
      { id: userId.toHexString(), username: "Pat", email: "pat@example.com" },
    );
    assert.deepEqual(shapePerson(userId, { username: "pat_h" }), {
      id: userId.toHexString(),
      username: "pat_h",
      email: "",
    });
    assert.deepEqual(shapePerson(userId, undefined), { id: userId.toHexString(), username: "", email: "" });
  });

  it("shapeDiagramInvite returns id, email, role and an ISO createdAt", () => {
    const inviteId = id();
    assert.deepEqual(
      shapeDiagramInvite({
        _id: inviteId,
        email: "a@example.com",
        role: "editor",
        invitedBy: id(),
        createdAt: new Date("2026-11-21T10:00:00.000Z"),
      }),
      { id: inviteId.toHexString(), email: "a@example.com", role: "editor", createdAt: "2026-11-21T10:00:00.000Z" },
    );
  });

  it("shapeMemberList lists people for every role and invites for the owner only", () => {
    const [owner, editor, ghost, inviteId] = [id(), id(), id(), id()];
    const diagram = {
      diagramId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      owner,
      members: [
        { user: editor, role: "editor", addedAt: new Date("2026-11-20T00:00:00.000Z") },
        { user: ghost, role: "viewer", addedAt: new Date("2026-11-22T00:00:00.000Z") },
      ],
      invites: [{ _id: inviteId, email: "a@example.com", role: "viewer", createdAt: new Date("2026-11-23T00:00:00.000Z") }],
    };
    const usersById = new Map([
      [owner.toHexString(), { _id: owner, fullName: "Olive", email: "olive@example.com" }],
      [editor.toHexString(), { _id: editor, username: "ed", email: "ed@example.com" }],
    ]);
    const asOwner = shapeMemberList({ diagram, role: "owner", usersById });
    assert.deepEqual(asOwner, {
      diagramId: diagram.diagramId,
      role: "owner",
      owner: { id: owner.toHexString(), username: "Olive", email: "olive@example.com" },
      members: [
        {
          id: editor.toHexString(),
          username: "ed",
          email: "ed@example.com",
          role: "editor",
          addedAt: "2026-11-20T00:00:00.000Z",
        },
        { id: ghost.toHexString(), username: "", email: "", role: "viewer", addedAt: "2026-11-22T00:00:00.000Z" },
      ],
      invites: [{ id: inviteId.toHexString(), email: "a@example.com", role: "viewer", createdAt: "2026-11-23T00:00:00.000Z" }],
    });
    const asViewer = shapeMemberList({ diagram, role: "viewer", usersById });
    assert.deepEqual(asViewer.invites, []);
    assert.deepEqual({ ...asViewer, invites: asOwner.invites, role: "owner" }, asOwner);
  });

  it("shapeMemberList copes with a diagram that has no invites field", () => {
    const owner = id();
    const shaped = shapeMemberList({
      diagram: { diagramId: "x", owner, members: [] },
      role: "owner",
      usersById: new Map(),
    });
    assert.deepEqual(shaped.invites, []);
    assert.deepEqual(shaped.members, []);
  });
});

describe("diagram member constants", () => {
  it("builds the full message from MAX_DIAGRAM_SEATS and freezes the constants", () => {
    assert.equal(MAX_DIAGRAM_SEATS, 10);
    assert.ok(DIAGRAM_MEMBER_MESSAGES.full.includes(String(MAX_DIAGRAM_SEATS)));
    assert.equal(DIAGRAM_MEMBER_MESSAGES.full, "A diagram can have at most 10 members and pending invites");
    assert.equal(MEMBER_WRITE_OPTIONS.timestamps, false);
    assert.equal(MEMBER_WRITE_OPTIONS.returnDocument, "after");
    assert.equal(MEMBER_WRITE_OPTIONS.runValidators, true);
    assert.equal(Object.isFrozen(DIAGRAM_MEMBER_MESSAGES), true);
    assert.equal(Object.isFrozen(MEMBER_WRITE_OPTIONS), true);
  });

  it("uses the documented messages", () => {
    assert.deepEqual({ ...DIAGRAM_MEMBER_MESSAGES }, {
      accountEmail: "Your account needs a valid email address",
      self: "You cannot invite yourself",
      alreadyMember: "This person is already a member",
      alreadyInvited: "This email is already invited",
      full: "A diagram can have at most 10 members and pending invites",
      ownerRole: "The owner's role cannot be changed",
      ownerLeave: "The owner cannot leave the diagram",
      conflict: "Diagram members changed. Please try again.",
      inviteNotFound: "Invitation not found",
      memberNotFound: "Member not found",
      ownerOnly: "Only the owner can manage members",
    });
  });
});
