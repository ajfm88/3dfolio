import Diagram from "../models/diagram.model.js";
import DiagramShare from "../models/diagramShare.model.js";
import DiagramVersion from "../models/diagramVersion.model.js";
import { parseDiagramId, roleOf } from "./diagramAccess.js";
import { MEMBER_WRITE_OPTIONS, invitesFor } from "./diagramMembers.js";
import { hasMember, idString, normalizeEmail } from "./projectMembership.js";

export const DIAGRAM_NOT_FOUND = "Diagram not found";

export async function loadDiagram(req) {
  const diagramId = parseDiagramId(req.params.diagramId);
  if (!diagramId) return { error: { status: 404, message: DIAGRAM_NOT_FOUND } };

  const me = req.user._id;
  const diagram = await Diagram.findOne({
    diagramId,
    $or: [{ owner: me }, { "members.user": me }],
  }).lean();
  if (!diagram) return { error: { status: 404, message: DIAGRAM_NOT_FOUND } };

  const role = roleOf(diagram, me);
  if (!role) return { error: { status: 404, message: DIAGRAM_NOT_FOUND } };
  return { diagram, role };
}

export async function ownedBytes(ownerId) {
  const rows = await Diagram.find({ owner: ownerId }).select("sizeBytes").lean();
  let usedBytes = 0;
  for (const row of rows) usedBytes += row.sizeBytes;
  const versions = await DiagramVersion.find({ owner: ownerId }).select("sizeBytes").lean();
  for (const row of versions) usedBytes += row.sizeBytes;
  const shares = await DiagramShare.find({ owner: ownerId }).select("sizeBytes").lean();
  for (const row of shares) usedBytes += row.sizeBytes;
  return usedBytes;
}

// Turns every pending invitation addressed to the caller's email into a
// membership. Each write is one guarded update on one diagram; a miss means
// someone else changed it and the next list tries again. The invitation
// already holds a seat, so no seat check is made here.
export async function claimInvites(user) {
  const email = normalizeEmail(user.email);
  if (!email) return 0;

  const me = user._id;
  const myId = idString(me);
  const diagrams = await Diagram.find({ "invites.email": email })
    .select("_id owner members invites")
    .lean();

  let added = 0;
  for (const diagram of diagrams) {
    let members = diagram.members;
    for (const invite of invitesFor(diagram, email)) {
      const scope = { invites: { $elemMatch: { _id: invite._id, email } } };
      const known = idString(diagram.owner) === myId || hasMember({ members }, myId);
      if (known) {
        await Diagram.findOneAndUpdate(
          { _id: diagram._id, ...scope },
          { $pull: { invites: { _id: invite._id } } },
          MEMBER_WRITE_OPTIONS,
        ).lean();
        continue;
      }
      const saved = await Diagram.findOneAndUpdate(
        { _id: diagram._id, owner: { $ne: me }, "members.user": { $ne: me }, ...scope },
        {
          $pull: { invites: { _id: invite._id } },
          $push: { members: { user: me, role: invite.role, addedAt: new Date() } },
        },
        MEMBER_WRITE_OPTIONS,
      ).lean();
      if (saved) {
        added += 1;
        members = saved.members;
      }
    }
  }
  return added;
}
