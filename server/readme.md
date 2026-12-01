# 3dfolio Backend (Server)

This is the backend for three parts of the site: the blog (`/blog`), the direct-message chat (`/chat`) and the collaborative workspace (`/sysdesign`). It is a REST API and a WebSocket server built with Express 5, MongoDB, Clerk and Socket.io.

The server holds the business logic, talks to the database, uploads media to ImageKit and delivers real-time events. The three features share Clerk sign-in, one MongoDB database and one deployment. Project chat in the workspace is separate from direct messages, but it reuses the same Socket.io server and the same upload code.

<div align="center">
  <img src="../mern.png" alt="MERN stack: MongoDB, Express, React, Node" width="600">
</div>

## Technologies Used

| Technology    | Version | Purpose                                       |
| ------------- | ------- | --------------------------------------------- |
| Node.js       | 18+     | Runtime environment                           |
| Express       | 5       | Web framework                                 |
| MongoDB Atlas | 6+      | NoSQL database                                |
| Mongoose      | 9       | MongoDB object modeling                       |
| Clerk         | 2       | Authentication, sessions, and user management |
| Socket.io     | 4       | Real-time messaging, presence and workspace   |
| ImageKit      | 7       | Media storage, CDN delivery, and transforms   |
| Multer        | 2       | Chat and project media upload handling        |
| CORS          | 2.8     | Cross-origin resource sharing                 |
| dotenv        | 17      | Environment variable management               |
| nodemon       | 3       | Hot reloading in development                  |

## Prerequisites

You need the following before you start:

- **Node.js** (v18 or higher)
- **npm** or **yarn**
- A **MongoDB Atlas** connection string
- A **Clerk** application: publishable key, secret key, and a webhook signing secret
- An **ImageKit** account: URL endpoint, public key, and private key

## Getting Started

### 1. Navigate to the Server Directory

```bash
cd server
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the `server/` directory:

```env
PORT=3000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/3dfolio?appName=Cluster0
CLERK_PUBLISHABLE_KEY=your-clerk-publishable-key
CLERK_SECRET_KEY=your-clerk-secret-key
CLERK_WEBHOOK_SIGNING_SECRET=your-clerk-webhook-signing-secret
IK_URL_ENDPOINT=your-imagekit-url-endpoint
IK_PUBLIC_KEY=your-imagekit-public-key
IK_PRIVATE_KEY=your-imagekit-private-key
```

The `MONGO_URI` must include the database name between the host and the query string. Atlas gives you a string without one. If you leave that part empty, the driver does not fail: it quietly connects to a database called `test`.

### 4. Start the Development Server

```bash
npm run dev
```

The API is then available at `http://localhost:3000`.

## Environment Variables

| Variable                       | Purpose                                                      |
| ------------------------------ | ------------------------------------------------------------ |
| `PORT`                         | Port to listen on (default `3000`)                           |
| `NODE_ENV`                     | `development` or `production`                                |
| `CLIENT_URL`                   | Comma-separated CORS allowlist (dev SPA + production domain) |
| `MONGO_URI`                    | MongoDB Atlas connection string, including the database name |
| `CLERK_PUBLISHABLE_KEY`        | Clerk publishable key                                        |
| `CLERK_SECRET_KEY`             | Clerk secret key, also verifies socket handshake tokens      |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Verifies inbound Clerk webhooks                              |
| `IK_URL_ENDPOINT`              | ImageKit URL endpoint                                        |
| `IK_PUBLIC_KEY`                | ImageKit public key                                          |
| `IK_PRIVATE_KEY`               | Signs blog upload params, uploads chat and project media     |

The `IK_PRIVATE_KEY` never leaves the server. The frontend consumes the ImageKit endpoint and public key through its own `VITE_IK_*` variables.

## Project Structure

```
server/
├── src/
│   ├── lib/
│   │   ├── db.js                     # MongoDB connection, exits the process on failure
│   │   ├── roles.js                  # resolveRole: Clerk claim, webhook-mirrored fallback
│   │   ├── imagekit.js               # Lazily built ImageKit client; DM folder /chat, project folder /collaborate
│   │   ├── rateLimit.js              # Pure per-socket token buckets and event limits
│   │   ├── projectCleanup.js          # Project content and Clerk user cleanup with live room hooks
│   │   ├── projectAccess.js          # Project roles, permission table, membership-scoped lookup, limits
│   │   ├── projectMembership.js      # Invite/member validation, email normalization, response shapes, snapshot guard
│   │   ├── projectMessages.js        # Project chat query, text, paging, and response whitelist
│   │   ├── diagramAccess.js          # Diagram roles, save parsing, and size limits
│   │   ├── diagramCleanup.js         # Owned diagram delete and Clerk user diagram cleanup
│   │   ├── diagramMembers.js         # Diagram member and invitation checks, guards and shapes
│   │   ├── diagramSnapshots.js       # Version and share snapshot parsing and response shapes
│   │   ├── diagramStore.js           # Diagram load and the owner's storage sum
│   │   ├── safeHandler.js            # Contains thrown errors and rejected promises in socket handlers
│   │   ├── workspaceRooms.js         # In-memory project rooms, join leases, and per-room serial queues
│   │   ├── turns.js                  # Pure turn state: holder, queue, grace, and idle
│   │   └── socket.js                 # Shared http.Server + Socket.io, auth, feature registration
│   ├── shared/
│   │   └── canvasOps.js              # Pure canvas op semantics shared by the server and the client
│   ├── middleware/
│   │   ├── auth.middleware.js        # protectRoute (signed in) and requireAdmin (role gate)
│   │   ├── increaseVisit.js          # Atomic $inc of a post's visit counter
│   │   ├── upload.middleware.js      # Multer config for chat media uploads
│   │   └── projectMessage.middleware.js # Project chat membership, then project-only upload errors
│   ├── controllers/
│   │   ├── auth.controller.js        # Returns the current synced user
│   │   ├── post.controller.js        # Post CRUD, featuring, and upload authorization
│   │   ├── comment.controller.js     # Comment list, add, and delete handlers
│   │   ├── message.controller.js     # Message history, conversations, and send + emit
│   │   ├── project.controller.js     # Project list, create, read, rename, and delete, scoped to membership
│   │   ├── diagram.controller.js     # Cloud diagram list, create, read, update, and delete
│   │   ├── diagramMember.controller.js # Diagram members, invitations, roles and leaving
│   │   ├── diagramShare.controller.js # Create, refresh, delete, and publicly read a share
│   │   ├── diagramVersion.controller.js # Record, list, read, and compare diagram versions
│   │   ├── projectMember.controller.js # Invitations and members: create, revoke, list, accept, decline, role, remove
│   │   └── projectMessage.controller.js # Project chat history and send, then room broadcast
│   ├── models/
│   │   ├── user.model.js             # Mongoose User model, shared identity for blog, DMs, and workspace
│   │   ├── post.model.js             # Mongoose Post model
│   │   ├── comment.model.js          # Mongoose Comment model
│   │   ├── message.model.js          # Mongoose Message model
│   │   ├── project.model.js          # Project ownership, members, and pending invites
│   │   ├── diagram.model.js          # Cloud diagram: content string, revision, members, and pending invitations
│   │   ├── diagramShare.model.js     # One public share snapshot per diagram
│   │   ├── diagramVersion.model.js   # Recorded diagram snapshots, collection diagramversions
│   │   ├── canvas.model.js           # One versioned canvas snapshot per project
│   │   └── projectMessage.model.js   # One project chat message; collection projectmessages
│   ├── routes/
│   │   ├── auth.route.js             # /api/auth routes
│   │   ├── post.route.js             # /api/posts routes
│   │   ├── comment.route.js          # /api/comments routes
│   │   ├── message.route.js          # /api/messages routes
│   │   ├── project.route.js          # /api/projects routes
│   │   ├── diagram.route.js          # /api/diagrams routes
│   │   └── share.route.js            # Public GET /api/shares/:shareId
│   ├── sockets/
│   │   ├── chat.socket.js            # Chat presence, typing, and disconnect handlers
│   │   └── workspace.socket.js       # Workspace join, leave, canvas, turns, cursors, and project typing
│   ├── webhooks/
│   │   └── clerk.webhook.js          # Clerk to MongoDB user sync and cascade deletes
│   └── index.js                      # Express app entry point
├── test/
│   ├── projectAccess.test.js         # Permission table, role resolution, invalid ids, limits
│   ├── diagramAccess.test.js         # Diagram permission table, parsing, limits, and schema
│   ├── diagram.api.test.js           # Diagram REST authority, revision check, and quotas
│   ├── diagramMembers.test.js        # Diagram member guards, shapes, and constants
│   ├── diagramSnapshots.test.js      # Snapshot parsing, paging, shapes, and schema
│   ├── models.test.js                # Project and Canvas schema validation without a database
│   ├── canvas.socket.test.js         # Canvas commit validation, persistence, and sync
│   ├── cursor.socket.test.js         # Cursor authority and volatile relay
│   ├── membership.socket.test.js     # Live removal, role changes, and project deletion
│   ├── projectCleanup.test.js        # Project and Clerk user cleanup cascades
│   ├── projectMember.api.test.js     # Invitation/member REST authority and guarded writes
│   ├── projectMembership.test.js     # Invite validation, resources, and snapshot guards
│   ├── rateLimit.test.js             # Pure token bucket refill and boundary rules
│   ├── rateLimit.socket.test.js      # Per-socket event budgets and refusal behavior
│   ├── canvasOps.test.js             # Canvas op validation, atomic apply, and normalization
│   ├── turn.socket.test.js           # Turn events, enforcement, grace, idle, and the sweeper
│   ├── turns.test.js                 # Turn request, release, reclaim, grace, and idle
│   ├── workspaceRooms.test.js        # Room registry and serial queue, with no database
│   ├── workspace.socket.test.js      # Join, leave, and cancellation, with models stubbed
│   ├── projectMessages.test.js       # Project message schema, cursor, and response shaping
│   ├── projectMessage.api.test.js    # History, send, upload rejection, and delete cascade
│   ├── projectTyping.socket.test.js  # Project typing authority and relay
│   └── imagekit.test.js              # DM /chat default and project /collaborate folder
├── .env                              # Environment variables
├── .env.example
├── package.json
└── readme.md
```

## Middleware Order

The order in `src/index.js` matters:

| Order | Middleware            | Note                                                 |
| ----- | --------------------- | ---------------------------------------------------- |
| 1     | `/api/webhooks/clerk` | Mounted with `express.raw()`, before any JSON parser |
| 2     | `cors()`              | Explicit allowlist from `CLIENT_URL`, no wildcard. Runs before the JSON parsers so a 413 still carries CORS headers |
| 3     | `/api/diagrams` JSON  | `express.json({ limit: "2mb" })` for diagram bodies only |
| 4     | `express.json()`      | 100 kB default for every other request body          |
| 5     | `clerkMiddleware()`   | Attaches Clerk session context to the request        |
| 6     | Routes                | `/`, `/health`, `/api/*`                             |
| 7     | Central error handler | Formats every failure into one JSON shape            |

The Clerk webhook is mounted first because its signature is verified against the exact raw bytes of the request body. Parsing the body first re-serializes it, and the signature check then fails on a body that looks identical but is not byte-for-byte the same.

`/api/diagrams` gets its own 2 MB JSON parser, mounted before the global 100 kB parser. body-parser skips a body that is already parsed, so the global parser leaves those requests alone. CORS runs before both parsers so a body that is too large still gets CORS headers.

## The Collaborative Workspace at a Glance

Most of this document is reference detail. This is the short version of how the workspace (`/sysdesign`) works on the server:

- **Projects and access.** A project has one owner and up to ten seats shared between members and pending invitations. Members are editors or viewers. Every project read and write is scoped to the caller's membership in the database query itself, so an outsider gets `404` and never learns that a project exists.
- **REST for durable things.** Projects, invitations, members and project chat messages go through `/api/projects`.
- **Sockets for live things.** A tab joins a project room with `workspace:join` and receives the saved canvas, the people present and the current turn.
- **One editor at a time.** Only the tab that holds the turn can change the canvas. Others queue for it. The server enforces this; the client only reflects it.
- **The server owns the canvas.** Every edit is a small batch of operations sent as `canvas:commit`. The server validates the batch with the same module the client uses (`src/shared/canvasOps.js`), saves it with a version check, and only then broadcasts it to everyone else.
- **Ephemeral state stays in memory.** Cursors, drag previews, typing, presence, turns and rate limits are never written to the database. This is why the service must run as a single instance.

Starter templates need nothing from the server. The client turns a template into ordinary canvas operations and sends them as one commit.

## API Endpoints

### Public Routes

| Method | Endpoint              | Description                                       |
| ------ | --------------------- | ------------------------------------------------- |
| GET    | `/`                   | Plain-text greeting                               |
| GET    | `/health`             | Liveness and readiness probe, returns `{ok:true}` |
| POST   | `/api/webhooks/clerk` | Clerk user sync, requires a valid signature       |
| GET    | `/api/shares/:shareId` | Public diagram share snapshot, response is `no-store` |

`GET /api/shares/:shareId` returns one share snapshot as `{ data: { id, updated_at, files: { "share.json": { filename, size, content } } } }` and sets `Cache-Control: no-store`.

### Auth Routes (Protected)

| Method | Endpoint          | Description                                  |
| ------ | ----------------- | -------------------------------------------- |
| GET    | `/api/auth/check` | Return the current user's synced MongoDB doc |

### Post Routes

| Method | Endpoint                 | Auth           | Description                                   |
| ------ | ------------------------ | -------------- | --------------------------------------------- |
| GET    | `/api/posts`             | Public         | List posts with filters, sorting, and paging  |
| GET    | `/api/posts/:slug`       | Public         | Get one post by slug, bumps its visit counter |
| GET    | `/api/posts/upload-auth` | Admin          | Signed params for a direct browser upload     |
| POST   | `/api/posts`             | Admin          | Create a post, slug derived from the title    |
| PATCH  | `/api/posts/feature`     | Admin          | Toggle a post's featured flag                 |
| DELETE | `/api/posts/:id`         | Admin or owner | Delete a post and cascade its comments        |

**Supported query parameters for `GET /api/posts`:**

| Parameter  | Values                                    | Description                      |
| ---------- | ----------------------------------------- | -------------------------------- |
| `cat`      | Any category slug                         | Filter by category               |
| `author`   | A username                                | Filter by author handle          |
| `search`   | Any string                                | Title search                     |
| `featured` | Truthy                                    | Return featured posts only       |
| `sort`     | `newest`, `oldest`, `popular`, `trending` | Defaults to `newest`             |
| `page`     | Number                                    | Page number, defaults to `1`     |
| `limit`    | Number                                    | Defaults to `10`, capped at `50` |

`trending` sorts by visit count within the last 7 days; `popular` sorts by all-time visits.

### Comment Routes

| Method | Endpoint                | Auth           | Description                          |
| ------ | ----------------------- | -------------- | ------------------------------------ |
| GET    | `/api/comments/:postId` | Public         | List a post's comments, newest first |
| POST   | `/api/comments/:postId` | Signed in      | Add a comment                        |
| DELETE | `/api/comments/:id`     | Admin or owner | Delete a comment                     |

### Message Routes (Protected)

All requests to `/api/messages` require a valid Clerk session. Chat has no public reads.

| Method | Endpoint                      | Description                                          |
| ------ | ----------------------------- | ---------------------------------------------------- |
| GET    | `/api/messages/users`         | Every other synced user, for starting a conversation |
| GET    | `/api/messages/conversations` | Users already messaged, most recent first            |
| GET    | `/api/messages/:id`           | Full message history with one user, oldest first     |
| POST   | `/api/messages/send/:id`      | Send text and/or one image or video                  |

Conversations are derived, not stored. There is no `conversations` collection. The sidebar list is a MongoDB aggregation over `messages` that groups by the other participant and keeps the most recent timestamp per group.

### Project Routes (Protected)

All requests to `/api/projects` require a valid Clerk session. These routes back the `/sysdesign` dashboard, the Share dialog and the project chat panel.

| Method | Endpoint                                  | Who                                       | Description                                  |
| ------ | ----------------------------------------- | ----------------------------------------- | -------------------------------------------- |
| GET    | `/api/projects`                           | Any signed-in user                        | Owned and shared projects, newest first      |
| POST   | `/api/projects`                           | Any signed-in user, under the cap         | Create a project                             |
| GET    | `/api/projects/:id`                       | Member (any role)                         | One project and the caller's role            |
| PATCH  | `/api/projects/:id`                       | Owner                                     | Rename or change the description             |
| DELETE | `/api/projects/:id`                       | Owner                                     | Delete the project, its canvas, and its chat |
| GET    | `/api/projects/:id/messages`              | Member (any role)                         | One page of project chat, oldest first       |
| POST   | `/api/projects/:id/messages`              | Member (any role)                         | Send text and/or one image or video          |
| POST   | `/api/projects/:id/invites`               | Owner                                     | Invite an email as editor or viewer          |
| DELETE | `/api/projects/:id/invites/:inviteId`     | Owner                                     | Revoke one pending invitation                |
| GET    | `/api/projects/invites/mine`              | Any signed-in user                        | The caller's own pending offers              |
| POST   | `/api/projects/invites/:inviteId/accept`  | The invited email                         | Join with the invitation's role              |
| POST   | `/api/projects/invites/:inviteId/decline` | The invited email                         | Decline one offer                            |
| PATCH  | `/api/projects/:id/members/:userId`       | Owner                                     | Change a member's role                       |
| DELETE | `/api/projects/:id/members/:userId`       | Owner, or the member leaving on their own | Remove a member or leave                     |

A non-member, or a request with an invalid id, gets `404`, so a project's existence never leaks. A member without permission gets `403`.

Project chat uses the same membership check. Owner, editor, and viewer may read and send without holding a turn and without a socket. The route authorizes the caller before it validates the query or reads an upload. A signed-out request is still `401` from `protectRoute`.

`GET /api/projects/:id/messages` accepts `limit`, `before`, and `beforeId`.

| Query | Rule |
| ----- | ---- |
| `limit` | Omitted means 50. A single decimal integer string from 1 to 50 is accepted. `0`, `51`, a prefix such as `10abc`, a repeated key, an array, or an object is `400` with `Limit must be a whole number from 1 to 50`. The server does not clamp. |
| `before` | Optional. It must be one canonical UTC timestamp, where `new Date(value).toISOString() === value`. Anything else is `400` with `before must be a UTC timestamp`. |
| `beforeId` | Optional tie-breaker. It requires `before`, or the response is `400` with `beforeId requires before`. It must be one 24-character hex id, stored lowercase. A bad id is `400` with `beforeId must be a message id`. It is not a lookup of another project's message. |

The query is always limited to the authorized project. With both cursor fields the filter is `createdAt < before` OR (`createdAt` equal to `before` AND `_id < beforeId`). With only `before`, it is strictly `createdAt < before`. Rows are read newest first (`createdAt` descending, then `_id` descending), `limit + 1` of them, and the extra row is dropped. The returned page is oldest first. `hasMore` is true only when that extra row existed. `nextCursor` is `{ before, beforeId }` taken from the oldest returned row when `hasMore` is true, and `null` otherwise. An empty page is `{ messages: [], hasMore: false, nextCursor: null }`.

Each message is exactly `{ _id, project, sender, text, image, video, createdAt, updatedAt }`. `sender` is `{ _id, fullName, img }`, or `null` when that user is gone. Email, Clerk ids, and `__v` are not included. Ids are strings and dates are ISO timestamps. Absent text, image, or video is `""`.

`POST /api/projects/:id/messages` accepts JSON or `multipart/form-data`. Missing `text` means empty text. Present `text` must be a string; a number, array, object, or repeated multipart field is `400` with `Message text must be text`. Length is checked against 2,000 characters before outer whitespace is trimmed, and internal newlines stay. The stored text is the trimmed string. The message needs trimmed text or one `media` file. Text plus one file is valid. Media alone is valid. An empty body is `400` with `A message needs text or one attachment`. Invalid text is `400` even when a file is attached, and ImageKit is not called. A request with no file does not check ImageKit. Body fields such as `_id`, `project`, `sender`, `image`, and `video` are ignored.

A file is uploaded only after that text check. Missing ImageKit configuration returns `503` with `Media upload is not configured`, and nothing is saved or broadcast. The file goes to the `/collaborate` folder. A `video/*` MIME is stored on `video`; any other accepted file is stored on `image`. After the upload returns, membership is read again. A caller who is no longer a member gets `404` and no insert. A member who cannot chat gets `403` with `You cannot chat in this project`. That second check is not a transaction with project deletion: a delete that lands after the insert has started can still leave the message, and a failed later check can leave the ImageKit file in place. There is no cleanup job for those files.

The save is awaited, the sender is populated with `_id fullName img`, and the whitelist above is built. Only then does the server emit a non-volatile `project:message` to `project:<projectId>`, including the sender's own sockets in that room. Sockets in another project, and sockets that are only in a per-user room, do not receive it. Sending does not create a workspace room. The HTTP response is `201` and `{ message }` with that same resource. A validation, upload, or save failure emits nothing. An upload or save that throws reaches the central error handler.

Owner delete still requires the manage permission and a `deleteOne` that matches the owner. Only after that delete removes a row does the handler delete the canvas and then `projectmessages` for that project. A missing canvas or an empty history is still success. The response is `200` with `{ "message": "Project deleted" }`. A non-owner, an outsider, an invalid id, or a delete that matches nothing does not delete messages. If message cleanup throws, the handler does not return success. Connected members are removed from the project room before that cleanup, and deleting a Clerk user also deletes the project messages they sent; see Live membership and User Synchronization.

### Invitations and Members

These seven routes sit on the same router, behind `protectRoute`. Identity is the synced user, `req.user._id` and `req.user.email`, never a body, query or header. The static `/invites/...` paths are registered before the generic `/:id` routes.

**Resources.** An `Invite` is exactly `{ _id, email, role, invitedBy, createdAt }` (`invitedBy` is a user id). An `OfferedInvite` is exactly `{ _id, project: { _id, name }, role, invitedBy: { _id, fullName, img } | null, createdAt }`, where `_id` is the invitation id, not the project id, and `invitedBy` is `null` when the inviter's account no longer exists. Ids are canonical strings and dates are ISO timestamps. No other field is returned: no email of anyone else, no `clerkId`, no `__v`, no roster, no other pending invitation and no canvas.

| Route | Success |
| ----- | ------- |
| `POST /:id/invites` | `201 { invite }` |
| `DELETE /:id/invites/:inviteId` | `200 { "message": "Invitation revoked" }` |
| `GET /invites/mine` | `200 { invites: [OfferedInvite] }`, newest first, ties by invitation id descending, `[]` when none |
| `POST /invites/:inviteId/accept` | `200 { projectId, role }` |
| `POST /invites/:inviteId/decline` | `200 { "message": "Invitation declined" }` |
| `PATCH /:id/members/:userId` | `200 { member: { userId, role } }` |
| `DELETE /:id/members/:userId` | `200 { "message": "Member removed" }` (owner) or `{ "message": "Project left" }` (self) |

**Order of checks.** Project routes validate the project id, then read the project scoped to the caller, then check the role, then validate the target and body. An outsider, a missing project and a malformed id are all `404 Project not found` before any body or target is examined. An editor or viewer attempting an owner operation is `403 Only the project owner can do that` before any body error. A member removing someone else is also `403` before the target's existence is revealed; removing yourself is allowed. After authorization, a malformed or absent invitation is `404 Invitation not found` and a malformed or absent member is `404 Member not found`. Admin users have no project privilege.

**Invitation recipients** are not members, so they are the one narrow exception to membership scoping. Reads and writes are scoped in the database to a **single** `invites` element that holds both the invitation id and the caller's normalized email (`$elemMatch`). A second invitation for the same person in the same project cannot authorize someone else's. A wrong email, missing, revoked or already-consumed invitation is `404 Invitation not found` with no metadata. Holding an invitation grants the offer and accept/decline only, not project detail, chat, canvas or sockets.

**Email.** A primitive string, trimmed, lowercased whole, at most 254 characters, matching `^[^\s@]+@[^\s@]+\.[^\s@]+$`, with no ASCII control characters. Plus tags and dots are preserved and provider aliases are not folded. Arrays, objects, numbers and `null` are never coerced. The caller's own account email is normalized the same way; if it is invalid, list/create/accept/decline answer `400 Your account needs a valid email address` (create only after owner authorization). This is a bounded product check, not email verification.

**Create invitation.** Body `{ email, role }` with `role` exactly `editor` or `viewer`; every other key is ignored. Errors, in order: `400 Email must be a valid address`, `400 Role must be editor or viewer`, `400 You cannot invite yourself`, `400 This person is already a member` (compared case-insensitively against the stored emails of this project's own member users only), `400 This email is already invited`, and `400 A project can have at most 10 members and pending invites`. Members and pending invitations share the ten seats, so a pending invitation reserves a seat even for someone who has not signed up. No account is created and no member is added.

**Accept.** Grants the role stored on the invitation; the request body is ignored. It removes the invitation and adds the member in one update, so a project that already uses ten seats can still accept (the invitation's seat is swapped for the member's). `400 Owner cannot join as a member` and `400 You are already a member` are refused. No socket room is joined and no turn is granted.

**Change role / remove.** The target is a stored member's user id, not an invitation id, a Clerk id or an email. `400 Owner role cannot be changed`; changing to the current role is a matched success. The owner cannot be removed and cannot leave (`400 Owner cannot leave the project`). Removing a member does not delete their messages or the canvas, and does not remove invitations by email.

**Concurrency.** Every membership write is a single atomic update on the Project document. The handler reads the project, decides, and then repeats in the write filter the authority it relied on (the owner or member, or the exact invitation element) plus a snapshot of the exact `members` and `invites` arrays, expressed as `$size` plus one `$elemMatch` per element, so ObjectIds and dates stay values and an empty array is `$size: 0`. A request that raced a newer change matches nothing and is not retried. It is classified by one fresh scoped read into the specific `404`/`403`/`400`, or else `400 Project membership changed. Please try again.` Of two requests that consume the same invitation exactly one succeeds, and a stale role change cannot recreate a removed member. A rename or description change does not invalidate a membership request. This was verified against an in-memory model that evaluates the real filters and updates; **no live MongoDB race test was run.**

**Live membership.** Removing a member or leaving revokes every attached tab immediately; demoting an editor revokes its turn and queue entries. Deleting a project revokes every attached tab and discards its room. These hooks act only within the current server process, so they require the existing single-instance deployment. The client listens for these changes and exposes sharing through the Share UI.

### Diagram Routes (Protected)

These five routes sit on `/api/diagrams`, behind `protectRoute`. They store drawDB diagrams for `/dbdesign`. Members and invitations are described in Diagram Members and Invitations below, and the role table is enforced on every route. The owner is never stored in `members`. A caller with no role gets `404` with `{ "message": "Diagram not found" }`, the same body for a missing id, a malformed id, and a stranger. A role without the permission gets `403`. No route answers 402.

| Route | Who | Success |
| ----- | --- | ------- |
| `GET /api/diagrams` | signed in | `200 { userId, diagrams }`. First turns the caller's pending invitations into memberships. Owned and member diagrams, newest `updatedAt` first. Each item is `diagramId`, `name`, `database`, `lastModified`, `sizeBytes`, `role`, `owner`. The list query leaves `content` out. |
| `POST /api/diagrams` | signed in | `201 { diagramId, revision, lastModified, sizeBytes }`. The caller becomes the owner, `revision` is 1, and `members` is empty. |
| `GET /api/diagrams/:diagramId` | owner, editor, or viewer | `200` the diagram, including `revision`, `canWrite`, and the stored content fields. |
| `PUT /api/diagrams/:diagramId` | owner or editor | `200 { diagramId, revision, lastModified, sizeBytes }`. The body includes `baseRevision`. The path id is the diagram that is saved. |
| `DELETE /api/diagrams/:diagramId` | owner | `204` with no body. |

`userId` and `owner.id` are hex strings. `owner` is `{ id, username, email }`, where `username` is the user's full name when they have one. `lastModified` is the diagram's `updatedAt` as an ISO timestamp. `canWrite` is true for an owner or an editor.

Checks run in this order. Create: diagram id, body, owned count, storage, then insert. A duplicate id is `409` with `A diagram with this id already exists`. Read, update, and delete: parse the id, then one query that matches only when the caller is the owner or a member. Update then checks edit permission, `baseRevision`, the body, the owner's storage, and a compare-and-set on `revision`. A stale `baseRevision` is `409` with `{ "message": "This diagram was changed somewhere else", "revision": <current> }`. Delete checks the delete permission, then removes that diagram.

| Status | When | Message |
| ------ | ---- | ------- |
| 400 | Bad or missing diagram id on create | `Invalid diagram id` |
| 400 | Body is not an object | `Diagram data must be an object` |
| 400 | Name is not text | `Name must be text` |
| 400 | Name is longer than 200 characters | `Name must be 200 characters or fewer` |
| 400 | Database type is not a known token | `Unknown database type` |
| 400 | A content list is missing or not a list | `<field> must be a list` |
| 400 | A content list contains a non-object | `<field> must contain objects` |
| 400 | `sqlHeader` is not text | `sqlHeader must be text` |
| 400 | `pan` is not a point | `pan must have numeric x and y` |
| 400 | `zoom` is not a positive finite number | `zoom must be a positive number` |
| 400 | The caller already owns 50 diagrams | `You can keep up to 50 cloud diagrams` |
| 400 | Update `baseRevision` is not an integer of 1 or more | `baseRevision must be a positive whole number` |
| 401 | Not signed in | `Unauthorized` |
| 403 | Update by a viewer | `You can only view this diagram` |
| 403 | Delete by an editor or a viewer | `Only the owner can delete this diagram` |
| 404 | No role, missing diagram, or malformed id | `Diagram not found` |
| 409 | Duplicate diagram id | `A diagram with this id already exists` |
| 409 | Stale revision | `This diagram was changed somewhere else`, plus `revision` |
| 413 | Content is over 1 MiB | `Diagram is too large` |
| 413 | The owner's stored bytes would pass 25 MiB, or the JSON body is over 2 MB | `Storage limit reached`, or the parser's body-size error |

A missing name becomes `Untitled diagram`. A missing database becomes `generic`. An editor's write counts against the diagram owner's storage, and the check replaces that diagram's current size with the new one. Two writes at the same time can both pass the count or storage read; that race is accepted.

| Limit | Value | Answer when exceeded |
| ----- | ----- | -------------------- |
| Content per diagram | 1 MiB (1,048,576 bytes) | 413 `Diagram is too large` |
| JSON body for `/api/diagrams` | 2 MB | 413 |
| Cloud diagrams owned per user | 50 | 400 `You can keep up to 50 cloud diagrams` |
| Storage per owner | 25 MiB (26,214,400 bytes) | 413 `Storage limit reached` |
| Versions kept per diagram | 20 | oldest removed on record |
| Seats per diagram (members plus pending invites) | 10 | 400 `A diagram can have at most 10 members and pending invites` |

Exactly 1,048,576 content bytes is allowed. The same 1 MiB limit applies to each version and each share snapshot. Storage is the sum of `sizeBytes` on the diagrams, versions and share snapshots that user owns.

### Diagram Versions and Sharing (Protected)

Six more routes sit on `/api/diagrams`, behind the same `protectRoute`. A version or a share stores JSON text the client built. The server checks that text, stores `JSON.stringify` of the parsed object, and returns that text unchanged. It does not convert the snapshot into the diagram `content` shape. A caller with no role still gets `404` with `{ "message": "Diagram not found" }` before anything else. A viewer who records a version or writes the share gets `403` with `{ "message": "You can only view this diagram" }`. No route answers 402.

| Route | Who | Success |
| ----- | --- | ------- |
| `GET /api/diagrams/:diagramId/versions?limit&cursor` | owner, editor, or viewer | `200 { data, pagination }`. `data` items are `{ version, committed_at, sizeBytes }`. `pagination` is `{ cursor, hasMore, limit, count }`. |
| `POST /api/diagrams/:diagramId/versions` | owner or editor | `201 { recorded: true, version }` when a row is stored. `200 { recorded: false, version }` when the normalized content matches the newest version. |
| `GET /api/diagrams/:diagramId/versions/:versionId` | owner, editor, or viewer | `200 { data: { id, committed_at, files: { "versionned.json": { filename, size, content } } } }` |
| `GET /api/diagrams/:diagramId/versions/:versionA/compare/:versionB` | owner, editor, or viewer | `200 { data: { contentA, contentB } }`. `versionB` may be the text `null`, and then `contentB` is `""`. |
| `PUT /api/diagrams/:diagramId/share` | owner or editor | `201 { shareId, created: true, sizeBytes, updatedAt }` on the first save. `200` with `created: false` and the same `shareId` when the snapshot is replaced. |
| `DELETE /api/diagrams/:diagramId/share` | owner or editor | `204` with no body, also when the diagram has no share. |

The body for record and for share is `{ content }`. `content` is JSON text of an object whose own `tables` field is an array. Other keys are ignored. List pages are newest first. `limit` defaults to 10 and must be from 1 to 20. `cursor` is a version id from the previous page. A cursor that does not match a version of this diagram returns an empty page. `hasMore` is true only when another version follows.

Recording the same normalized content as the newest version stores nothing, skips the storage check, and answers `recorded: false` with that version. A diagram keeps its newest 20 versions. Recording one more deletes the oldest after the new row is stored. A version the prune is about to remove still counts toward the storage check. Versions and the share snapshot count toward the diagram owner's 25 MiB, including when an editor writes. The check reads storage before the write, so two writes at the same time can overshoot it slightly.

The first share save creates the row. A later save keeps `shareId`, so a link already sent keeps working, and replaces `content`, `sizeBytes`, and `updatedBy`. The public read is `GET /api/shares/:shareId` (no sign-in). Its body uses `share.json` in the same file shape, and the response is `no-store`.

A version or share written while its diagram is being deleted can remain as an orphan. An orphan version is not visible, because every diagram route loads the diagram first. An orphan share is different: the public read looks it up by share id without loading the diagram, so its link can still answer until the owner's account is deleted. Both still count toward that owner's storage, and deleting the owner's account removes it.

| Status | When | Message |
| ------ | ---- | ------- |
| 400 | `content` is not text | `Snapshot content must be text` |
| 400 | `content` is not JSON text of an object | `Snapshot content must be a JSON object` |
| 400 | The object has no `tables` array | `Snapshot content must have a tables list` |
| 400 | `limit` is not a whole number from 1 to 20 | `Invalid limit` |
| 400 | `cursor` is not a version id | `Invalid cursor` |
| 403 | A viewer records a version or writes the share | `You can only view this diagram` |
| 404 | No role, missing diagram, or malformed diagram id | `Diagram not found` |
| 404 | Missing, malformed, or another diagram's version id | `Version not found` |
| 404 | Missing or malformed share id on the public read | `Share not found` |
| 413 | Normalized content is over 1 MiB | `Diagram is too large` |
| 413 | The owner's stored bytes would pass 25 MiB | `Storage limit reached` |

## Authorization

All protected routes require a Clerk session token in the request header:

```
Authorization: Bearer <session_token>
```

The frontend and the API are on different origins (Vercel and Render), so a session cookie would not be sent. The token is passed explicitly.

Authorization runs in two tiers:

| Middleware     | Answers            | Behavior                                                           |
| -------------- | ------------------ | ------------------------------------------------------------------ |
| `protectRoute` | Are you signed in? | Resolves the Clerk session to a MongoDB user on `req.user`         |
| `requireAdmin` | Are you allowed?   | Reads the role from the Clerk session claim, falls back to the doc |

Roles come from Clerk's `public_metadata`, and the webhook mirrors them onto the MongoDB user. They are never read from user input, so a client cannot promote itself. Delete routes accept either an admin or the owner, and the ownership check is part of the query itself (`findOneAndDelete({ _id, user: req.user._id })`), not a separate read followed by a check.

The admin role applies to the blog only. Workspace access is decided per project by ownership and membership, and an admin has no extra rights in someone else's project.

On a missing or invalid session the server responds with:

```json
{ "message": "Unauthorized" }
```

### Diagram Members and Invitations (Protected)

Five more routes sit on `/api/diagrams`, behind the same `protectRoute`. The owner of a cloud diagram invites people by email as editor or viewer, changes their role, removes them and revokes pending invitations. Anyone with a role sees who is on the diagram, and a member can leave. A caller with no role gets `404` with `{ "message": "Diagram not found" }` before anything else. No route answers 402.

| Route | Who | Success |
| ----- | --- | ------- |
| `GET /api/diagrams/:diagramId/members` | owner, editor, or viewer | `200 { diagramId, role, owner, members, invites }`. `owner` is `{ id, username, email }`. Each member is `{ id, username, email, role, addedAt }`, in stored order; a member whose user row is gone has empty `username` and `email`. `invites` is `[{ id, email, role, createdAt }]` for the owner and `[]` for everyone else. |
| `POST /api/diagrams/:diagramId/invites` | owner | `201 { invite }` with `{ id, email, role, createdAt }`. The body is `{ email, role }`; only those keys are read. |
| `DELETE /api/diagrams/:diagramId/invites/:inviteId` | owner | `200 { message: "Invitation revoked" }` |
| `PATCH /api/diagrams/:diagramId/members/:userId` | owner | `200 { member: { id, role } }`. The body is `{ role }`. Setting the role a member already has also answers 200. |
| `DELETE /api/diagrams/:diagramId/members/:userId` | owner removes anyone; a member removes only themselves | `200 { message: "Member removed" }`, or `{ message: "Diagram left" }` when a member leaves. |

There is no accept step and no email is sent. The next time the invitee lists their diagrams (`GET /api/diagrams`), the server turns every invitation addressed to their email into a membership with the invited role, and the diagram appears in the list. The invitation already holds a seat, so the claim never adds one. Until then `GET /api/diagrams/:diagramId` is still `404` for the invitee. A diagram has at most 10 seats, members plus pending invites; the owner is not a seat. Membership changes are not edits of the diagram, so they do not change `lastModified` or `revision`.

Invite checks run in this order: owner, body, the owner's own email, then the invited email against the owner's (`You cannot invite yourself`), a member's email, a pending invite, and the seat limit. Every membership write is one guarded update on one diagram whose filter repeats the authority it relied on and a snapshot of `members` and `invites`, so a request that raced another change matches nothing. It is never retried: a fresh read answers the specific error, or the generic conflict. Diagrams saved before this feature have no `invites` field, and the snapshot accepts a missing field as empty.

| Status | When | Message |
| ------ | ---- | ------- |
| 400 | Bad email in an invite | `Email must be a valid address` |
| 400 | Bad role | `Role must be editor or viewer` |
| 400 | The owner's own account has no valid email | `Your account needs a valid email address` |
| 400 | Inviting yourself | `You cannot invite yourself` |
| 400 | Inviting a member | `This person is already a member` |
| 400 | Inviting an email that already has an invite | `This email is already invited` |
| 400 | Ten members and invites already | `A diagram can have at most 10 members and pending invites` |
| 400 | Changing the owner's role | `The owner's role cannot be changed` |
| 400 | The owner removing themselves | `The owner cannot leave the diagram` |
| 400 | A write lost a race | `Diagram members changed. Please try again.` |
| 403 | A non-owner invites, revokes, changes a role or removes someone else | `Only the owner can manage members` |
| 404 | No role, missing or malformed diagram id | `Diagram not found` |
| 404 | Unknown or malformed invite id | `Invitation not found` |
| 404 | Unknown or malformed member id (owner) | `Member not found` |

A leaving member's recorded versions stay.

## User Synchronization

Clerk owns identity and MongoDB owns application data. Every Clerk user has a matching local `User` document, kept in sync in two ways:

| Mechanism   | Trigger                                        | Effect                                  |
| ----------- | ---------------------------------------------- | --------------------------------------- |
| Webhook     | `user.created`, `user.updated`, `user.deleted` | Upserts or deletes the MongoDB user     |
| Route guard | Every protected request                        | Resolves the session to the synced user |

If a request arrives before the webhook has synced its user, the guard returns `404` and does not crash.

Deleting a Clerk user cascades. The workspace cleanup runs first: it deletes the projects that user owns along with their canvases and chat, removes the user from other projects and from any live project room, removes invitations sent to their email, and deletes the project messages they wrote. Deleting a user also deletes their cloud diagrams, their versions and their share snapshots, and removes their diagram memberships and the diagram invitations addressed to their email (without changing those diagrams' `lastModified`), after the workspace cleanup and before the User row is deleted. Then the `User` document is deleted, followed by that user's posts, comments and direct messages. If the workspace cleanup fails, the `User` row is left in place so that Clerk's webhook retry can run it again.

## Socket.io Events

Handlers live in per-feature modules under `src/sockets/`, registered from `src/lib/socket.js`.

The server is created as an `http.Server`, not through `app.listen()`, so Express handles REST and Socket.io handles WebSockets on the same port in the same process.

Sockets authenticate exactly like REST requests: the client sends its Clerk session token in `handshake.auth.token`, the server verifies it and resolves it to the synced MongoDB user. Every socket joins a room named for its user id, so emits reach all of that user's open tabs.

The chat uses the `typing`, `getOnlineUsers` and `newMessage` events. Every event with a `workspace:`, `canvas:`, `cursor:`, `turn:`, `presence:` or `project:` prefix belongs to the workspace (`/sysdesign`).

### Client to Server

| Event    | Payload                    | Description                               |
| -------- | -------------------------- | ----------------------------------------- |
| `typing`          | `{ receiverId, isTyping }` | Relayed to the recipient, never persisted |
| `workspace:join`  | `{ projectId, tabId }`     | Acked. Joins `project:<projectId>` and returns the saved snapshot |
| `workspace:leave` | `{ projectId }`            | Leaves that project room. No acknowledgement |
| `canvas:commit`   | `{ projectId, baseVersion, ops }` | Acked. Saves one batch when this connection may edit |
| `canvas:sync`     | `{ projectId }`            | Acked. Returns the current saved canvas for any joined role |
| `canvas:preview`  | `{ projectId, nodes: [{ id, position, width?, height? }] }` | Volatile, no ack. Emitted at most every 50ms during drag/resize. Sent only by the tab holding the turn. Nodes are 1–50; `width` and `height` are both present or both absent. |
| `cursor:move`     | `{ projectId, x, y }` | Volatile, no ack. Sent by any joined member (owner, editor, viewer). Position is in canvas flow coordinates. Throttled at 50ms. |
| `cursor:leave`    | `{ projectId }` | Volatile, no ack. Sent when the local cursor leaves the canvas wrapper. |
| `turn:request`    | `{ projectId }` | No ack. A joined owner or editor asks for the turn. The answer is the next `turn:state`. |
| `turn:release`    | `{ projectId }` | No ack. Any joined tab may send it. The holder passes the turn to the next queued tab. |
| `turn:cancel`     | `{ projectId }` | No ack. Any joined tab may send it. That tab leaves the queue. |
| `turn:reclaim`    | `{ projectId }` | No ack. A joined owner takes the turn. An editor's call changes nothing. |
| `project:typing`  | `{ projectId, isTyping }` | No ack. Any joined member. `isTyping` must be a boolean. Unknown fields are ignored. |

`workspace:join` ignores a call that has no acknowledgement function. `projectId` is a 24-character hex ObjectId and `tabId` is a UUID v4; both are matched case-insensitively and stored lowercase. Any other field on the payload is ignored. The server uses the authenticated socket user, never a user id or role in the payload.

A successful acknowledgement looks like this:

```json
{
  "ok": true,
  "project": { "_id": "…", "name": "Design", "description": "" },
  "role": "owner",
  "canvas": { "nodes": [], "edges": [], "version": 0 },
  "participants": [
    { "userId": "…", "fullName": "Ada", "img": "", "role": "editor" }
  ],
  "turn": {
    "holder": null,
    "holderSince": null,
    "queue": [],
    "idleDeadline": null,
    "graceUntil": null,
    "serverNow": 1760000000000
  },
  "serverNow": 1760000000000
}
```

`participants` lists every user who currently has a socket in the project: owner, editor, and viewer, including the joiner. Tabs of the same user are one row. `userId` is the Mongo id, sorted lexicographically. `fullName` and `img` come from the user document read during that join, and an empty profile field is `""`. The row has no email, Clerk id, tab id, or socket id. The list lives only in this process. A restart clears it, and the next join builds it again. It is not the global chat presence map. `turn` is the public turn state: `holder`, `holderSince`, `queue`, `idleDeadline`, `graceUntil`, and `serverNow`. `holder` is null when nobody holds the turn, and each queue entry is `{ userId, tabId }`.

Failures carry only `ok` and `message`. `"Project not found"` covers a bad id, a missing project, and a caller who cannot read it. `"Invalid workspace request"` covers a malformed payload or tab id. `"Workspace request superseded"` covers a join cancelled by a newer join, leave, or disconnect. `"Unable to open workspace"` covers an unexpected database or adapter failure; the server logs the cause and does not return it. `"Too many requests"` covers a join that arrived after this socket had used its join budget.

Each join checks membership with the same scoped project query as REST, including when the room is already cached. The caller's `fullName` and `img` come from the synced user document. The first join of a project upserts a Canvas with insert-only defaults, normalizes `nodes` and `edges` in memory, and keeps the stored `version`. Joining does not rewrite an existing graph or save later edits. A duplicate-key race reads the canvas that won the unique index.

The room registry is in-memory and single-process. A restart drops it; the client reconnects, joins again, and loads the stored snapshot. Joining itself does not save edits. After a join, the open tab sends each accepted gesture as `canvas:commit` and applies `canvas:ops` from other sockets, including the same user's other tabs. The confirmed version moves only when a commit is acknowledged or a snapshot is installed. Unsent edits are discarded on disconnect, route exit, sign-out, or recovery. A reject, a timeout, a version gap, or a remote edit that arrives while local work is queued replaces that optimistic graph with the server snapshot and does not replay it. A timeout still reads `canvas:sync` because the save may have landed. Only the tab holding the turn can commit, and a commit refused during a hand-off resyncs instead of merging.

`canvas:commit` and `canvas:sync` ignore a call that has no acknowledgement function. `projectId` is the same 24-character hex id as join, matched without case and stored lowercase. Any other field on the envelope is ignored, including a user id, role, or `updatedBy`. `baseVersion` has to be a nonnegative integer below `Number.MAX_SAFE_INTEGER`. `ops` has to be an array of 1 to 50 entries. The shared canvas module checks each operation and is the only place that strips fields. A batch is never truncated or partly applied.

Both events require a connected socket whose finished join is still current. An in-flight join is not enough, and neither event creates a room or a canvas. A newer join, a leave for that same project, or a disconnect drops that authority immediately, even when removal of the registry connection is still queued. A leave for a different project does not. Before a save or a snapshot, the handler reads membership again with the same scoped project query as REST and refreshes the cached role. A viewer may sync and may not commit. Only the tab holding the turn may commit. `canWrite` is that check. It accepts only the connection object stored on the room.

One room has one write queue. Commits and syncs for that project run in order. Two projects do not wait on each other. A queued commit or sync that loses its join, because of leave, disconnect, or a newer join, makes no write. The caller hears `"Workspace request superseded"` when that socket is still connected. A save that has already been sent to the database is not cancelled. If it matches, the room cache moves forward and `canvas:ops` is broadcast even when the sender has gone. That sender gets a success acknowledgement only when the same socket is still the joined connection.

A successful commit acknowledges `{ "ok": true, "version": 5 }` and does not return the graph. The broadcast goes to `project:<projectId>` except the sending socket, so that user's other tabs receive it. It is not volatile, it is not sent on the per-user chat room, and it is not a global emit:

```json
{ "projectId": "…", "version": 5, "ops": [], "by": "<authenticated user id>" }
```

`ops` in that event are the normalized operations, and `by` is the authenticated user. The conditional update matches `project` and `version`, sets `nodes`, `edges`, and `updatedBy` from that user, and increments `version`. Nothing is upserted. The cache changes only after `acknowledged` is true and exactly one document matched.

`"Canvas version mismatch"` includes the current `{ nodes, edges, version }` when the sender is still allowed to edit and the base version is stale, or when the conditional update matches nothing and a reload finds the saved canvas. `"You cannot edit this canvas"` is a joined viewer, with no canvas attached. `applyOps` failures use that module's message and include the unchanged canvas for the same still-authorized sender. `"Project not found"` covers a bad id, a socket that is not joined, a missing member, and a missing canvas on reload. `"Invalid canvas request"` covers a malformed envelope. `"Unable to save canvas"` and `"Unable to sync canvas"` cover database and other operational failures. `"Too many requests"` covers a commit or sync that arrived after this socket had used that event's budget. Those responses are `{ "ok": false, "message" }` only. The server logs the cause and does not return it. A refusal is not logged.

A write that throws, or that comes back without an acknowledgement, does not advance the cache and does not broadcast. The room then reloads the saved canvas before a later commit or sync can succeed. A reload that fails stays closed rather than serving the cache from before the uncertain write. Sync normally returns that cache without writing. It does not increment the version, broadcast, or create a canvas. A snapshot is a copy of the whitelisted fields.

The queue and the refresh flag live in this process. A restart loads the saved canvas on the next join. Two server instances would not share them. Previews are a volatile relay with no ack and no persistence, and each client drops an overlay 3 seconds after its last sample. Only the tab holding the turn may send one. Cursor events are ephemeral and do not touch the database; they are relayed only to connected sockets in the project room. `project:typing` uses that same completed join. The payload is a plain object, `projectId` is a 24-character hex id stored lowercase, and `isTyping` is a boolean. A bad payload, a socket that is not in that finished join, or a cached role that cannot chat is dropped with no acknowledgement. The relay is volatile and excludes the sending socket. It does not read or write the database, enqueue canvas work, or mark turn activity. A leave for a different project does not remove this authority. A leave for this project, a disconnect, or a join that has not finished does.

Only the tab holding the turn may commit or send a preview. A holder who disconnects or leaves keeps the turn for 20 seconds when someone else is still in the project, and the same tab id can take it back by joining again. A holder who is alone loses the turn immediately, because an empty room is discarded. While at least one tab is waiting, 2 minutes without a commit or a preview passes the turn on. The sweeper runs every 5 seconds, so a hand-off can land up to 5 seconds after the deadline. Turn state is kept in memory only and is lost on restart.

`tabId` comes from the tab's `sessionStorage` so a reconnect in the same tab repeats an id. Connections are still keyed by socket id, so two tabs remain two connections even when a duplicated tab copied the same id. One socket is in one project room at a time, separate from its per-user chat room. Leave and disconnect remove that socket. The room is discarded when it has no sockets, no join still in progress, and no commit or sync still holding it. A held save keeps the same cache and queue, so a join that arrives during that save waits for it and then reads the saved version.

### Rate limits

Each socket has its own token buckets, kept in memory on this process and dropped when the socket or the process goes away. A restart does not restore them. A bucket's size is also its refill rate, so a quiet socket can burst one second of tokens and then continues at that many tokens per second. `workspace:leave` and `disconnecting` are never limited. `cursor:move` and `cursor:leave` share the cursor bucket. `turn:request`, `turn:release`, `turn:cancel`, and `turn:reclaim` share the turn bucket. Every other limited event has its own bucket.

| Bucket | Events | Per second |
| --- | --- | --- |
| `join` | `workspace:join` | 3 |
| `commit` | `canvas:commit` | 20 |
| `sync` | `canvas:sync` | 5 |
| `preview` | `canvas:preview` | 30 |
| `cursor` | `cursor:move`, `cursor:leave` | 30 |
| `typing` | `project:typing` | 5 |
| `turn` | `turn:request`, `turn:release`, `turn:cancel`, `turn:reclaim` | 5 |

A refused `workspace:join`, `canvas:commit`, or `canvas:sync` acknowledges `{ "ok": false, "message": "Too many requests" }` when the caller passed an acknowledgement function. The same three events, and every other refused event, are dropped silently when there is no acknowledgement function. Nothing is relayed, saved, or logged.

### Server to Client

| Event            | Payload                    | Description                               |
| ---------------- | -------------------------- | ----------------------------------------- |
| `getOnlineUsers` | `string[]` of user ids     | Broadcast on every connect and disconnect |
| `typing`         | `{ userId, isTyping }`     | Sent to the recipient's room only         |
| `newMessage`     | The saved message document | Sent to the recipient's room on send      |
| `workspace:role` | `{ projectId, role }` | Non-volatile, no ack; sent to each attached socket of the affected user. Role is `editor` or `viewer`. |
| `workspace:removed` | `{ projectId, reason }` | Non-volatile, no ack; `removed` goes to each affected socket, `deleted` to the project room. |
| `canvas:ops`     | `{ projectId, version, ops, by }` | After a saved commit, to the project room except the sender |
| `canvas:preview` | `{ projectId, by, nodes }` | Volatile relay of a drag/resize sample. `by` is the authenticated Mongo userId. Sent to the project room except the sender. Overlay expires 3s after last sample; a canonical position/size update clears it immediately. Only the tab holding the turn is relayed. |
| `turn:state`     | `{ projectId, holder, holderSince, queue, idleDeadline, graceUntil, serverNow }` | Not volatile. Sent with `io.to` to `project:<projectId>` on every turn change. `holder` is `{ userId, tabId }` or null. `queue` entries are `{ userId, tabId }`. Activity moves `idleDeadline` at most every 5 seconds, and only while someone is waiting. |
| `cursor:move`    | `{ projectId, userId, x, y }` | Volatile relay of a remote cursor position. `userId` is the authenticated Mongo userId. Relayed with `socket.to(room).volatile.emit`, so every other socket in the project room receives it and the sender does not. One latest position per user; other tabs of the same user replace it. Viewers also emit. |
| `cursor:leave`   | `{ projectId, userId }` | Volatile relay. Sent when a remote cursor leaves the canvas. The UI removes that user's cursor immediately. |
| `presence:update` | `{ projectId, participants }` | Full roster after a join attaches or a socket is removed. Not volatile, no ack, and not written to the database. Sent with `io.to` to `project:<projectId>` only, including sockets still in that room. The user drops off when their last tab leaves or disconnects. |
| `project:message` | `{ projectId, message }` | Not volatile. Sent with `io.to` to `project:<projectId>` after the message is saved, including the sender's tabs. `message` is the same whitelist as `GET` and `POST`. |
| `project:typing`  | `{ projectId, userId, isTyping }` | Volatile. `socket.to` on that project room, so the sending socket is excluded and its other tabs are included. `userId` is the authenticated socket user. Not stored, and it does not refresh the turn idle clock. |

Presence is an in-memory map of `userId` to a `Set` of socket ids. A user goes offline only once their last tab disconnects. That map is global chat presence. Workspace participants are a separate project-room roster and are not derived from it. Every handler is wrapped so that an exception inside one event cannot take down the process, which also serves the blog and the chat. Workspace join acknowledges on the same event instead of emitting a second one.

## Request & Response Examples

### GET `/api/posts?cat=development&sort=popular&page=1&limit=10`

**Response:**

```json
{
  "posts": [
    {
      "_id": "64f1a2b3c4d5e6f7a8b9c0d2",
      "user": {
        "_id": "64f1a2b3c4d5e6f7a8b9c0d1",
        "username": "ajfm88",
        "img": ""
      },
      "title": "Building a shared backend for two features",
      "slug": "building-a-shared-backend-for-two-features",
      "desc": "Why one Express API beats two.",
      "category": "development",
      "img": "/blog/cover.png",
      "isFeatured": false,
      "visit": 42,
      "createdAt": "2026-03-15T10:00:00.000Z"
    }
  ],
  "hasMore": true
}
```

`hasMore` is counted against the same filtered query the page was fetched with, so it stays correct once `cat`, `author`, or `search` narrows the set.

### POST `/api/posts`

**Request body:**

```json
{
  "title": "My post",
  "desc": "Short summary",
  "category": "development",
  "content": "<p>Body HTML</p>",
  "img": "/blog/cover.png"
}
```

Only those five fields are read. `user` comes from the session and `slug` is derived from the title, so authorship, `isFeatured`, and `visit` cannot be set from the request body.

### POST `/api/messages/send/:id`

Sent as `multipart/form-data` with `text` (optional) and `media` (optional, one image or video). At least one must be present.

**Response:**

```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d3",
  "senderId": "64f1a2b3c4d5e6f7a8b9c0d1",
  "receiverId": "64f1a2b3c4d5e6f7a8b9c0d4",
  "text": "Look at this",
  "image": "https://ik.imagekit.io/<id>/chat/photo.jpg",
  "createdAt": "2026-03-15T10:05:00.000Z"
}
```

The same document is emitted to the recipient's room as `newMessage`.

### GET `/api/projects`

**Response:**

```json
{
  "owned": [
    {
      "_id": "64f1a2b3c4d5e6f7a8b9c0d5",
      "name": "Checkout service",
      "description": "Payment path and the services around it.",
      "role": "owner",
      "memberCount": 1,
      "owner": {
        "_id": "64f1a2b3c4d5e6f7a8b9c0d1",
        "fullName": "Alejandro Foucault",
        "img": ""
      },
      "createdAt": "2026-03-15T10:00:00.000Z",
      "updatedAt": "2026-03-15T10:00:00.000Z"
    }
  ],
  "shared": [
    {
      "_id": "64f1a2b3c4d5e6f7a8b9c0d6",
      "name": "Edge cache",
      "description": "",
      "role": "editor",
      "memberCount": 2,
      "owner": {
        "_id": "64f1a2b3c4d5e6f7a8b9c0d4",
        "fullName": "Sam Rivera",
        "img": ""
      },
      "createdAt": "2026-03-14T10:00:00.000Z",
      "updatedAt": "2026-03-16T10:00:00.000Z"
    }
  ]
}
```

List items never include `invites`.

### GET `/api/projects/:id`

Called as the owner.

**Response:**

```json
{
  "project": {
    "_id": "64f1a2b3c4d5e6f7a8b9c0d5",
    "name": "Checkout service",
    "description": "Payment path and the services around it.",
    "owner": {
      "_id": "64f1a2b3c4d5e6f7a8b9c0d1",
      "fullName": "Alejandro Foucault",
      "img": ""
    },
    "members": [
      {
        "user": {
          "_id": "64f1a2b3c4d5e6f7a8b9c0d4",
          "fullName": "Sam Rivera",
          "img": ""
        },
        "role": "editor",
        "addedAt": "2026-03-16T12:00:00.000Z"
      }
    ],
    "invites": [
      {
        "_id": "64f1a2b3c4d5e6f7a8b9c0d7",
        "email": "teammate@example.com",
        "role": "viewer",
        "invitedBy": "64f1a2b3c4d5e6f7a8b9c0d1",
        "createdAt": "2026-03-16T12:30:00.000Z"
      }
    ],
    "createdAt": "2026-03-15T10:00:00.000Z",
    "updatedAt": "2026-03-16T12:30:00.000Z"
  },
  "role": "owner"
}
```

A non-owner member receives no `invites` key. It is absent, not an empty array.

### GET `/api/projects/:id/messages?limit=2`

Called by a member. The first page omits both cursors.

**Response:**

```json
{
  "messages": [
    {
      "_id": "64f1a2b3c4d5e6f7a8b9c0d8",
      "project": "64f1a2b3c4d5e6f7a8b9c0d5",
      "sender": {
        "_id": "64f1a2b3c4d5e6f7a8b9c0d1",
        "fullName": "Alejandro Foucault",
        "img": ""
      },
      "text": "First note",
      "image": "",
      "video": "",
      "createdAt": "2026-11-11T12:00:00.000Z",
      "updatedAt": "2026-11-11T12:00:00.000Z"
    }
  ],
  "hasMore": true,
  "nextCursor": {
    "before": "2026-11-11T12:00:00.000Z",
    "beforeId": "64f1a2b3c4d5e6f7a8b9c0d8"
  }
}
```

The next page sends both `before` and `beforeId` from `nextCursor`. The last page returns `hasMore: false` and `nextCursor: null`.

### POST `/api/projects/:id/messages`

JSON, text only:

```json
{ "text": "  Saved with the newline\nin the middle  " }
```

The stored `text` is `Saved with the newline\nin the middle`. A body longer than 2,000 characters before that trim is rejected.

Multipart uses the field `text` (optional) and one file field named `media`. The file is an image or a video, at most 25 MB, and is stored under `/collaborate`.

**Response `201`:**

```json
{
  "message": {
    "_id": "64f1a2b3c4d5e6f7a8b9c0d9",
    "project": "64f1a2b3c4d5e6f7a8b9c0d5",
    "sender": {
      "_id": "64f1a2b3c4d5e6f7a8b9c0d1",
      "fullName": "Alejandro Foucault",
      "img": ""
    },
    "text": "Look at this",
    "image": "https://ik.imagekit.io/<id>/collaborate/photo.jpg",
    "video": "",
    "createdAt": "2026-11-11T12:00:02.000Z",
    "updatedAt": "2026-11-11T12:00:02.000Z"
  }
}
```

That `message` object is also the `message` field of the `project:message` event. The chat panel that renders this history is not on the server; the server stores and broadcasts it.

## Database Schema

### Users Collection

Written by the Clerk webhook, never by user input. There is one canonical field per concept, shared by the blog, the chat and the workspace.

```
{
  _id:        ObjectId,
  clerkId:    String (unique, the join back to Clerk),
  email:      String (unique),
  fullName:   String (display name in chat and the workspace),
  username:   String (blog author handle),
  img:        String (avatar, used by every feature),
  role:       String (user | admin),
  savedPosts: [String],
  createdAt:  Date,
  updatedAt:  Date
}
```

### Posts Collection

```
{
  _id:        ObjectId,
  user:       ObjectId (ref: User),
  title:      String,
  slug:       String (unique, URL-safe),
  desc:       String,
  category:   String (defaults to "general"),
  content:    String (rich-text HTML),
  img:        String (ImageKit CDN URL),
  isFeatured: Boolean,
  visit:      Number,
  createdAt:  Date,
  updatedAt:  Date
}
```

### Comments Collection

```
{
  _id:       ObjectId,
  user:      ObjectId (ref: User),
  post:      ObjectId (ref: Post),
  desc:      String,
  createdAt: Date,
  updatedAt: Date
}
```

### Messages Collection

```
{
  _id:        ObjectId,
  senderId:   ObjectId (ref: User),
  receiverId: ObjectId (ref: User),
  text:       String (optional),
  image:      String (optional, ImageKit URL),
  video:      String (optional, ImageKit URL),
  createdAt:  Date,
  updatedAt:  Date
}
```

### Projects Collection

```
{
  _id:         ObjectId,
  name:        String (required, trimmed, 1–80 characters),
  description: String (default: "", trimmed, max 500 characters),
  owner:       ObjectId (ref: User, required, indexed),
  members:     [{                       // default: []; no subdocument _id
    user:      ObjectId (ref: User, required),
    role:      String (required, enum: "editor" | "viewer"),
    addedAt:   Date (default: Date.now)
  }],
  invites:     [{                       // default: []; each invite keeps its _id
    _id:       ObjectId,
    email:     String (required, lowercase, trimmed),
    role:      String (required, enum: "editor" | "viewer"),
    invitedBy: ObjectId (ref: User, required),
    createdAt: Date (default: Date.now)
  }],
  createdAt:   Date,
  updatedAt:   Date
}
Indexes: { owner: 1 }, { "members.user": 1 }, { "invites.email": 1 }
```

The owner isn't stored in `members`; ownership takes priority when resolving a role.

### Canvases Collection

```
{
  _id:       ObjectId,
  project:   ObjectId (ref: Project, required, unique),
  nodes:     [Mixed] (default: []),
  edges:     [Mixed] (default: []),
  version:   Number (default: 0, min: 0),
  updatedBy: ObjectId (ref: User, optional),
  createdAt: Date,
  updatedAt: Date
}
Index: { project: 1 } (unique)
```

Canvas content is validated field by field by the shared canvas ops module, not the schema. The first workspace join creates an empty snapshot if one does not exist. Join normalizes the loaded graph in memory and does not write that normalized graph back. Edits made after the snapshot loads are committed by the client through `canvas:commit`. A reconnect loads the stored snapshot again and drops anything that was still unsent.

### Project Messages Collection

Collection name: `projectmessages`. This is separate from the direct-message `messages` collection.

```
{
  _id:       ObjectId,
  project:   ObjectId (ref: Project, required),
  sender:    ObjectId (ref: User, required),
  text:      String (default: "", max 2000),
  image:     String (default: ""),
  video:     String (default: ""),
  createdAt: Date,
  updatedAt: Date
}
Index: { project: 1, createdAt: -1, _id: -1 }
```

A saved message needs nonblank text or exactly one of `image` and `video`. Numbers, arrays, and objects are not cast into those strings. Owner delete removes every row whose `project` is the deleted project. Direct messages are not part of that cascade.

### Diagrams Collection

Collection name: `diagrams`. `content` is the diagram as a JSON string. The server does not query inside it. The owner is never stored in `members`.

```
{
  _id:        ObjectId,
  diagramId:  String (required, unique, client UUID, stored lowercase),
  owner:      ObjectId (ref: User, required, indexed),
  name:       String (required, max 200 characters),
  database:   String (required, max 32 characters),
  content:    String (required, JSON text of the diagram),
  sizeBytes:  Number (required, min 0, UTF-8 byte length of content),
  revision:   Number (required, min 1, default 1),
  members:    [{                      // default: []; no subdocument _id
    user:     ObjectId (ref: User, required),
    role:     String (required, enum: "editor" | "viewer"),
    addedAt:  Date (default: Date.now)
  }],
  invites:    [{                      // default: []; pending invitations by email
    _id:       ObjectId,
    email:     String (required, lowercase, trimmed),
    role:      String (required, enum: "editor" | "viewer"),
    invitedBy: ObjectId (ref: User, required),
    createdAt: Date (default: Date.now)
  }],
  createdAt:  Date,
  updatedAt:  Date
}
Indexes: { diagramId: 1 } unique, { owner: 1 }, { "members.user": 1 }, { "invites.email": 1 }
```

`content` holds `{ tables, references, notes, areas, views, enums, types, sqlHeader, pan, zoom }` in that key order. `sizeBytes` is the UTF-8 length of that string. `updatedAt` is the `lastModified` the client shows. An update is stored only when `revision` still equals the caller's `baseRevision`, and the stored revision then increases by 1.

### Diagram Versions Collection

Collection name: `diagramversions`. `content` is opaque JSON text supplied by the client. It is not the diagram `content` shape. `owner` is the diagram's owner when the version is recorded.

```
{
  _id:         ObjectId,
  versionId:   String (required, unique, 40 lowercase hex characters),
  diagram:     ObjectId (ref: Diagram, required),
  owner:       ObjectId (ref: User, required, indexed),
  recordedBy:  ObjectId (ref: User, required),
  content:     String (required, normalized JSON text),
  contentHash: String (required, SHA-256 hex of content),
  sizeBytes:   Number (required, min 0, UTF-8 byte length of content),
  createdAt:   Date
}
Indexes: { versionId: 1 } unique, { owner: 1 }, { diagram: 1, createdAt: -1, _id: -1 }
```

There is no `updatedAt`. A diagram keeps its newest 20 versions.

### Diagram Shares Collection

Collection name: `diagramshares`. One share per diagram. Refreshing a share keeps its `shareId`.

```
{
  _id:       ObjectId,
  shareId:   String (required, unique, 22 URL-safe characters),
  diagram:   ObjectId (ref: Diagram, required, unique),
  owner:     ObjectId (ref: User, required, indexed),
  updatedBy: ObjectId (ref: User, required),
  content:   String (required, normalized JSON text),
  sizeBytes: Number (required, min 0, UTF-8 byte length of content),
  createdAt: Date,
  updatedAt: Date
}
Indexes: { shareId: 1 } unique, { diagram: 1 } unique, { owner: 1 }
```

## Validation Rules

### Posts

| Field      | Rules                                              |
| ---------- | -------------------------------------------------- |
| `title`    | Required                                           |
| `content`  | Required                                           |
| `slug`     | Derived from the title, unique, collision-suffixed |
| `desc`     | Optional, defaults to an empty string              |
| `category` | Optional, defaults to `general`                    |
| `img`      | Optional, ImageKit path                            |

### Comments

| Field  | Rules                                     |
| ------ | ----------------------------------------- |
| `desc` | Required                                  |
| `user` | Set from the session, never from the body |
| `post` | Set from the URL parameter                |

### Media Uploads

| Rule             | Blog covers                         | Chat media              | Project chat media      |
| ---------------- | ----------------------------------- | ----------------------- | ----------------------- |
| Path             | Browser directly to ImageKit        | Through the server      | Through the server      |
| ImageKit folder  | Chosen by the editor upload         | `/chat`                 | `/collaborate`          |
| Accepted formats | Images                              | `image/*` and `video/*` | `image/*` and `video/*` |
| Max file size    | ImageKit account limit              | 25 MB                   | 25 MB                   |
| Authorization    | Admin, signed params, 30 min expiry | Signed-in session       | Project member          |

Blog covers upload straight from the browser because the editor references the returned URL in a later step. Chat media goes through the server because `sendMessage` needs the media URL before it can save the message and emit it over the socket.

Project chat uses the same 25 MB image and video parser and the same `media` field as direct messages. One file is stored under `/collaborate`. A direct message still uses `/chat` when its caller passes one argument. A project upload that is too large answers `400` with `File too large`. A field other than `media`, or a second file, answers `400` with `Unexpected file field`. A file that is neither an image nor a video answers `400` with `Only image and video uploads are allowed`. Those three mappings apply only to the project route. Direct-message upload errors are unchanged. Missing ImageKit configuration is `503` with `Media upload is not configured`, and only when the project request includes a file.

## Error Handling

All errors are handled by the central error handler in `src/index.js`. Every error response follows the same structure:

```json
{ "message": "Something went wrong!" }
```

| Situation                                    | Status Code |
| -------------------------------------------- | ----------- |
| Success                                      | 200         |
| Resource created                             | 201         |
| Bad request, or an invalid webhook signature | 400         |
| Not signed in, or an invalid session         | 401         |
| Signed in but not permitted                  | 403         |
| Not found, or a Clerk user not yet synced    | 404         |
| Unhandled server error                       | 500         |
| ImageKit not configured on this deployment   | 503         |

The `503` is deliberate. A third-party integration that is not configured is a deployment state, not a bug, so the frontend can say that uploads are unavailable and does not show a generic crash.

## Deployment

The service is deployed on Render as a Web Service.

| Setting           | Value         |
| ----------------- | ------------- |
| Root Directory    | `server`      |
| Build Command     | `npm install` |
| Start Command     | `npm start`   |
| Health Check Path | `/health`     |

Set every environment variable except `PORT`, which Render injects and expects the app to bind to. `CLIENT_URL` holds the comma-separated production origin plus `http://localhost:5173` for local frontend development against the live API.

The Clerk webhook endpoint is registered in the Clerk dashboard as `https://<service>.onrender.com/api/webhooks/clerk`, subscribed to `user.created`, `user.updated`, and `user.deleted`, with its signing secret set as `CLERK_WEBHOOK_SIGNING_SECRET`. Clerk sessions are customized to include `{ "metadata": "{{user.public_metadata}}" }` so the role is readable straight off the session claim.

An external cron job calls `/health` every 10 minutes, which keeps the free-tier instance from spinning down after 15 minutes of inactivity. The job is kept outside the repo on purpose.

### Single instance

Project rooms, participants, turns, cursors, the per-room write queue, rate-limit buckets and the live-membership hooks all live in one process's memory. Run the service as exactly one instance. A restart drops sockets and turns, but nothing that was saved is lost. Scaling out would need the Socket.io Redis adapter and shared turn state, which is not built.

## Available Scripts

| Script          | Description                                             |
| --------------- | ------------------------------------------------------- |
| `npm run dev`   | Start development server with hot reloading via nodemon |
| `npm start`     | Start without nodemon; this is what Render runs         |
| `npm test`      | Run the whole server test suite with `node:test`        |
| `npm run build` | No-op, the server ships as plain ESM                    |

---

<a href="https://ajfm88-3dfolio-api.onrender.com"><img src="https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render" alt="backend on render"/></a>
