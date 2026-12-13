---
name: verify-offline-write-queue
description: Model-check the offline write queue (frontend/src/shared/offline, used by workout set logging and weigh-ins) for duplicated, lost and reordered writes. Use before and after any change to the queue store, drain loop, createSyncedWrite, the hydration/online hooks, or the backend's logSet insert.
---

# Verify the offline write queue

Workout sets and weigh-ins made offline are queued in IndexedDB and replayed to the backend when
the connection returns. This skill checks a TLA+ model of that queue with TLC, over every order
in which a small number of tabs, writes, drains and connection changes can happen.

## The three rules

| Rule | In plain words | Harm when it breaks |
|---|---|---|
| `NoDuplicate` | No write is inserted twice. | A set appears twice in the workout, each copy numbered `max + 1`. |
| `NoLoss` | A write the user was told is saved or queued is on the backend, or still somewhere it will be sent from. | A set the app showed as queued never reaches the workout. |
| `InOrder` | Writes reach the backend in the order the user made them. | Set numbers come out in the wrong order; an older queued weigh-in overwrites a newer one. |

## Does your change touch it?

Yes if it edits any file in the coverage record below, changes when `drain()` is called, changes
what is persisted, or adds a new caller of `createSyncedWrite`. `check.sh` prints `STALE` when a
covered file differs from the sync commit.

## Run

```bash
.claude/skills/verify-offline-write-queue/scripts/check.sh
```

About 80 seconds. It needs Docker (it runs TLC in the `eclipse-temurin:21-jre` image) or a local
Java 11+. The first run downloads `tla2tools.jar` v1.7.4 from the tlaplus GitHub release into
`tmp/formal/` and refuses it unless the sha256 matches the one pinned in the script.

It checks each rule in six scenarios and compares the outcome with the recorded one:

| Scenario | What may happen | Recorded result |
|---|---|---|
| `baseline` | One tab. It stays open while draining, answers arrive, and the user submits only once the queue has loaded and is empty or while offline. | all three rules hold |
| `lostResponse` | The backend commits a write but the answer never arrives. | all three rules hold |
| `closeMidDrain` | The tab is closed or reloaded while a drain is running. | all three rules hold |
| `earlyWrite` | The user submits before the persisted queue has loaded. | `NoLoss`, `InOrder` break |
| `overtake` | The user submits online while older writes are still queued. | `InOrder` breaks |
| `twoTabs` | A second tab on the same browser. | `NoLoss`, `InOrder` break |

The last line is `RESULT: as recorded` or `RESULT: CHANGED`. The breaks are known findings in the
current code (see below), not errors in the check.

```bash
.claude/skills/verify-offline-write-queue/scripts/check.sh mutants
```

Proves the check can fail: it breaks the model three ways (the backend ignores the write id, the
drain overwrites the queue with its snapshot, a failed item rotates to the back) and requires each
to break its rule. Run it after editing the model; a mutant whose `sed` no longer matches means the line moved.

```bash
.claude/skills/verify-offline-write-queue/scripts/check.sh trace twoTabs NoLoss
```

Prints TLC's shortest counterexample for one scenario and rule.

## Reading a result

Read every result with the `/statechart` skill: it tells each rule break as its shortest path in
plain words, and draws the state chart when the rules hold. It runs TLC itself and needs its own
Java and TLC; if it cannot get them on this machine, `check.sh trace` gives the same path as raw
TLC states. In a trace, `mem` is a tab's in-memory queue, `idb` the persisted one, `server` the
rows inserted, `logged` the order the user submitted.

- **`as recorded`, and you changed covered code.** Not enough. First confirm the model still
  describes the code (next section), then rerun.
- **A rule that held now breaks.** Read the path. If every step is something the changed code can
  do, the change introduced a bug: report the path in the code's words and stop. If a step cannot
  happen in the code, the model is wrong: fix the action, say why in the commit, rerun `mutants`.
- **A rule that broke now holds.** Either the change fixed a finding or the model lost a
  behaviour. Find the action the fix corresponds to. If the fix is real, update the expected
  column in `scripts/check.sh` (`SCENARIOS`), the tables here, and the findings list.
- **`error`.** TLC did not finish; read `tmp/formal/work/<scenario>-<rule>/tlc.out`.

Never weaken a rule, add a scenario switch, or narrow the baseline to turn a break into a pass.

## Changing the code on purpose

Change `model/OfflineQueue.tla` in the same commit, action by action, using the coverage record.
One action is one indivisible step in the code: an `await` in the code is a boundary between two
actions, and a new `await` usually means a new action. Then run `check.sh` and `check.sh mutants`.
Move the sync commit below only after reading each covered file at the new commit against its
action.

## Coverage record

Sync commit: `c89410e` — the model was last confirmed against the code at this commit.

| Model action | Code |
|---|---|
| `OpenTab`, `Hydrate` | `frontend/src/shared/offline/offline-queue-store.ts`: `persist(...)` options, `onRehydrateStorage`, `setHasHydrated`; `useOfflineSync.ts` first effect (`setOwnerUserId`). Zustand 5.0.15 `persist`: the stored queue replaces the in-memory one, and every `set()` writes the whole persisted state. |
| `Enqueue` | `offline-queue-store.ts` `enqueue` |
| `SubmitQueued`, `SubmitSaved`, `SubmitLostAnswer` | `frontend/src/shared/offline/create-synced-write.ts`, the returned function; callers `frontend/src/features/workout-logs/offline.ts`, `frontend/src/features/daily-log/offline.ts` |
| `DrainStart` | `offline-queue-store.ts` `drain`, up to `const queued = get().queue`; triggered by `useOfflineSync.ts` second effect |
| `DrainSendOk`, `DrainSendLostAnswer`, `DrainSendFails` | `frontend/src/shared/offline/drain-queue.ts`, one pass of the `while` loop |
| `DrainFinish` | `offline-queue-store.ts` `drain`, from `const retained` through `finally` |
| `CloseTab`, `GoOffline`, `GoOnline` | the browser; `useOnlineStatus.ts` |
| `Insert`: one row per write id | `create-synced-write.ts` makes the id once per submit and `enqueue` stores it as the queued item's `id`; `drain-queue.ts` passes `item.id` to the handler; `frontend/src/features/workout-logs/offline.ts` and `actions.ts` send it as `clientWriteId`; `backend/src/workout-logs/workout-logs.service.ts` `logSet` inserts with `onConflictDoNothing` on `(workout_log_id, client_write_id)` |

## Bounds and what is left out

Checked: 1 or 2 tabs, 3 writes, 2 concurrent drain attempts, 3 tab opens, at most 4 backend rows.
A pass covers the model within those bounds, not the running system.

Assumed: every write is a workout set, the only insert. A weigh-in is an upsert by date
(`daily-logs.service.ts` `setWeight`), so a repeat cannot duplicate it and it ignores the write
id; a third kind of queued write that inserts needs its own key, or `NoDuplicate` no longer
describes it. Also assumed: a persist write to IndexedDB is one step with the `set()` that causes it; a drain may
start whenever the tab is loaded and online (the code starts one only on an `online` event or
after hydration, which is a subset).

Not modelled: the shared-device owner switch (`setOwnerUserId` clearing the queue), refused
writes (`PermanentWriteError`, `dropped`), a queued type with no registered handler, session
expiry, the service worker's read cache, and whether a queued write is ever sent — the rules are
safety rules, so a write that stays queued forever passes `NoLoss`.

## Findings at the sync commit

Each is a rule break in the current code; `check.sh trace <scenario> <rule>` shows the path.

1. **Lost write with two tabs** (`twoTabs`). Each tab persists its own in-memory queue over the
   shared IndexedDB value, so one tab's queued write is erased by the other's next change.
2. **Lost write before hydration** (`earlyWrite`). A write queued before the IndexedDB read
   resolves is replaced by the stored queue. Not on a browser's very first load, where nothing is
   stored; the model does not make that distinction.
3. **Out-of-order writes** (`overtake`, `earlyWrite`, `twoTabs`). An online submit goes straight
   to the backend even when older writes are still queued, so it arrives first.

Fixed by the write id (`clientWriteId`): duplicate sets after a lost answer, after a reload
mid-drain, and with two tabs. The `noWriteId` mutant brings them back.
