import Diagram from "../models/diagram.model.js";
import DiagramShare from "../models/diagramShare.model.js";
import DiagramVersion from "../models/diagramVersion.model.js";
import { normalizeEmail } from "./projectMembership.js";

export async function deleteDiagramAndContent(diagram) {
  // Versions and the share go first, then the diagram.
  await DiagramVersion.deleteMany({ diagram: diagram._id });
  await DiagramShare.deleteMany({ diagram: diagram._id });
  await Diagram.deleteOne({ _id: diagram._id, owner: diagram.owner });
}

// Pulling a deleted user out of other owners' diagrams is not an edit of those
// diagrams, so their updatedAt (drawDB's lastModified) stays as it was.
export async function deleteUserDiagramData(user) {
  const owned = await Diagram.find({ owner: user._id }).select("_id owner").lean();
  for (const diagram of owned) {
    await deleteDiagramAndContent(diagram);
  }
  await Diagram.updateMany(
    { "members.user": user._id },
    { $pull: { members: { user: user._id } } },
    { timestamps: false },
  );
  const email = normalizeEmail(user.email);
  if (email) {
    await Diagram.updateMany(
      { "invites.email": email },
      { $pull: { invites: { email } } },
      { timestamps: false },
    );
  }
  await DiagramVersion.deleteMany({ owner: user._id });
  await DiagramShare.deleteMany({ owner: user._id });
}
