import test from "node:test";
import assert from "node:assert/strict";
import { MEMBER_TEXT, canManage, displayName, memberRows, roleLabel, seatsUsed } from "../src/cloud/members.js";

const data = {
  owner: { id: "1", username: "Ana", email: "ana@example.com" },
  members: [
    { id: 2, username: "Jo", email: "jo@example.com", role: "editor", addedAt: "today" },
    { id: "3", email: "sal@example.com", role: "viewer", addedAt: "tomorrow" },
  ],
};

test("memberRows keeps the owner first, then members in response order", () => {
  assert.deepEqual(memberRows(data, "2"), [
    { id: "1", name: "Ana", email: "ana@example.com", role: "owner", isOwner: true, isMe: false, addedAt: null },
    { id: 2, name: "Jo", email: "jo@example.com", role: "editor", isOwner: false, isMe: true, addedAt: "today" },
    { id: "3", name: "sal@example.com", email: "sal@example.com", role: "viewer", isOwner: false, isMe: false, addedAt: "tomorrow" },
  ]);
});

test("memberRows marks nobody for an unmatched or null user id", () => {
  for (const id of ["other", null]) {
    assert.ok(memberRows(data, id).every((row) => !row.isMe));
  }
});

test("displayName falls back from username to email to Unknown user", () => {
  assert.equal(displayName(data.owner), "Ana");
  assert.equal(displayName({ username: "", email: "ana@example.com" }), "ana@example.com");
  assert.equal(displayName({}), "Unknown user");
});

test("seatsUsed includes members and invitations and tolerates missing arrays", () => {
  assert.equal(seatsUsed({ ...data, invites: [{}] }), 3);
  assert.equal(seatsUsed(data), 2);
  assert.equal(seatsUsed({ invites: [{}] }), 1);
  assert.equal(seatsUsed({}), 0);
});

test("roleLabel labels known roles and only the owner can manage", () => {
  assert.deepEqual(["owner", "editor", "viewer", "unknown"].map(roleLabel), ["Owner", "Editor", "Viewer", ""]);
  assert.deepEqual(["owner", "editor", "viewer", undefined].map((role) => canManage({ role })), [true, false, false, false]);
});

test("MEMBER_TEXT is frozen and formats the seat count and removal prompt", () => {
  assert.ok(Object.isFrozen(MEMBER_TEXT));
  assert.equal(MEMBER_TEXT.seats(3), "3 of 10 seats used");
  assert.equal(MEMBER_TEXT.removeConfirm("Ana"), "Remove Ana from this diagram? They lose access right away.");
});
