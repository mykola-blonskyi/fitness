---------------------------- MODULE OfflineQueue ----------------------------
(* The offline write queue in frontend/src/shared/offline/, and the one      *)
(* backend fact it depends on: logSet inserts one row per write id           *)
(* (backend/src/workout-logs/workout-logs.service.ts). Each action names the *)
(* code it stands for; SKILL.md holds the full coverage record.              *)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  Tabs,       \* browser tabs open on the app, sharing one IndexedDB
  Writes,     \* the writes the user makes (workout sets)
  Drains,     \* how many drain() calls can be in flight at once
  Allowed,    \* which scenarios beyond the baseline may happen (see below)
  MaxOpens,   \* bound: tab opens
  MaxServer   \* bound: rows the backend may hold

\* Scenarios, each switched on by naming it in Allowed:
\*   "lostResponse"  the backend commits a write but the answer never arrives
\*   "closeMidDrain" a tab is closed or reloaded while its drain is running
\*   "earlyWrite"    the user submits before the persisted queue has loaded
\*   "overtake"      the user submits online while older writes are still queued
\* A second tab is switched on by giving Tabs two members.

VARIABLES
  net,      \* TRUE when a request reaches the backend
  tab,      \* per tab: "closed", "loading" (hasHydrated false) or "ready"
  read,     \* per tab: the IndexedDB value its hydration read captured at open
  mem,      \* per tab: the store's in-memory `queue`
  idb,      \* the persisted `queue` under fitness-offline-write-queue
  syncing,  \* per tab: the store's `isSyncing`
  drain,    \* per drain: its tab, its snapshot `queued`, and `remaining`
  server,   \* rows the backend inserted, in insert order
  logged,   \* the writes in the order the user submitted them
  told,     \* per write: what the UI told the user ("none", "saved", "queued")
  opens

vars == <<net, tab, read, mem, idb, syncing, drain, server, logged, told, opens>>

Idle == [tab |-> "none", snap |-> <<>>, rem |-> <<>>, phase |-> "idle"]
Has(seq, w) == \E i \in DOMAIN seq : seq[i] = w
Without(seq, gone) == SelectSeq(seq, LAMBDA w : w \notin gone)
Members(seq) == {seq[i] : i \in DOMAIN seq}
Busy(t) == \E d \in Drains : drain[d].tab = t

\* logSet: a write id already stored is not inserted again.
Insert(w) == IF Has(server, w) THEN server ELSE Append(server, w)   \* onConflictDoNothing

Init ==
  /\ net = TRUE
  /\ tab = [t \in Tabs |-> "closed"]
  /\ read = [t \in Tabs |-> <<>>]
  /\ mem = [t \in Tabs |-> <<>>]
  /\ idb = <<>>
  /\ syncing = [t \in Tabs |-> FALSE]
  /\ drain = [d \in Drains |-> Idle]
  /\ server = <<>>
  /\ logged = <<>>
  /\ told = [w \in Writes |-> "none"]
  /\ opens = 0

\* The page loads; persist starts its IndexedDB read (offline-queue-store.ts, persist()).
OpenTab(t) ==
  /\ tab[t] = "closed"
  /\ opens < MaxOpens
  /\ tab' = [tab EXCEPT ![t] = "loading"]
  /\ read' = [read EXCEPT ![t] = idb]
  /\ opens' = opens + 1
  /\ UNCHANGED <<net, mem, idb, syncing, drain, server, logged, told>>

\* The read resolves: the persisted queue replaces the in-memory one, then
\* setHasHydrated and setOwnerUserId each call set(), which writes the whole
\* state back (onRehydrateStorage, useOfflineSync.ts first effect).
Hydrate(t) ==
  /\ tab[t] = "loading"
  /\ tab' = [tab EXCEPT ![t] = "ready"]
  /\ mem' = [mem EXCEPT ![t] = read[t]]
  /\ idb' = read[t]
  /\ UNCHANGED <<net, read, syncing, drain, server, logged, told, opens>>

\* enqueue() in offline-queue-store.ts: append, and persist writes the whole queue.
Enqueue(t, w) ==
  /\ mem' = [mem EXCEPT ![t] = Append(@, w)]
  /\ idb' = Append(mem[t], w)
  /\ told' = [told EXCEPT ![w] = "queued"]

CanSubmit(t, w) ==
  /\ told[w] = "none"
  /\ tab[t] = "ready" \/ (tab[t] = "loading" /\ "earlyWrite" \in Allowed)

\* createSyncedWrite, offline or the request fails: the write is queued.
SubmitQueued(t, w) ==
  /\ CanSubmit(t, w)
  /\ ~net
  /\ logged' = Append(logged, w)
  /\ Enqueue(t, w)
  /\ UNCHANGED <<net, tab, read, syncing, drain, server, opens>>

\* createSyncedWrite, online: the Server Action runs and answers.
SubmitSaved(t, w) ==
  /\ CanSubmit(t, w)
  /\ net
  /\ "overtake" \in Allowed \/ (mem[t] = <<>> /\ ~Busy(t))
  /\ logged' = Append(logged, w)
  /\ server' = Insert(w)
  /\ told' = [told EXCEPT ![w] = "saved"]
  /\ UNCHANGED <<net, tab, read, mem, idb, syncing, drain, opens>>

\* createSyncedWrite, online: the backend inserts the row, the answer is
\* lost, the catch block queues the write.
SubmitLostAnswer(t, w) ==
  /\ CanSubmit(t, w)
  /\ net
  /\ "lostResponse" \in Allowed
  /\ "overtake" \in Allowed \/ (mem[t] = <<>> /\ ~Busy(t))
  /\ logged' = Append(logged, w)
  /\ server' = Insert(w)
  /\ Enqueue(t, w)
  /\ UNCHANGED <<net, tab, read, syncing, drain, opens>>

\* drain() in offline-queue-store.ts, up to its snapshot of the queue.
DrainStart(t, d) ==
  /\ tab[t] = "ready"
  /\ net
  /\ drain[d] = Idle
  /\ ~syncing[t]                                   \* if (get().isSyncing) return
  /\ syncing' = [syncing EXCEPT ![t] = TRUE]
  /\ drain' = [drain EXCEPT ![d] = [tab |-> t, snap |-> mem[t], rem |-> mem[t], phase |-> "sending"]]
  /\ UNCHANGED <<net, tab, read, mem, idb, server, logged, told, opens>>

\* drainQueue's loop body in drain-queue.ts: one `await handler(item.payload, item.id)`.
DrainSendOk(d) ==
  /\ drain[d].phase = "sending" /\ drain[d].rem # <<>>
  /\ net
  /\ server' = Insert(Head(drain[d].rem))
  /\ drain' = [drain EXCEPT ![d].rem = Tail(@)]
  /\ UNCHANGED <<net, tab, read, mem, idb, syncing, logged, told, opens>>

DrainSendLostAnswer(d) ==
  /\ drain[d].phase = "sending" /\ drain[d].rem # <<>>
  /\ net
  /\ "lostResponse" \in Allowed
  /\ server' = Insert(Head(drain[d].rem))
  /\ drain' = [drain EXCEPT ![d].phase = "stopped"]
  /\ UNCHANGED <<net, tab, read, mem, idb, syncing, logged, told, opens>>

\* The handler throws: keep the item and everything behind it.
DrainSendFails(d) ==
  /\ drain[d].phase = "sending" /\ drain[d].rem # <<>>
  /\ ~net
  /\ drain' = [drain EXCEPT ![d].phase = "stopped"]           \* break
  /\ UNCHANGED <<net, tab, read, mem, idb, syncing, server, logged, told, opens>>

\* drain() after drainQueue returns: drop the settled ids from the live
\* queue, persist it, clear isSyncing.
DrainFinish(d) ==
  /\ drain[d].phase = "stopped" \/ (drain[d].phase = "sending" /\ drain[d].rem = <<>>)
  /\ LET t == drain[d].tab
         settled == Members(drain[d].snap) \ Members(drain[d].rem)
         kept == Without(mem[t], settled)                     \* recompute against the live queue
     IN /\ mem' = [mem EXCEPT ![t] = kept]
        /\ idb' = kept
        /\ syncing' = [syncing EXCEPT ![t] = FALSE]
  /\ drain' = [drain EXCEPT ![d] = Idle]
  /\ UNCHANGED <<net, tab, read, server, logged, told, opens>>

\* The tab is closed or reloaded: everything in memory goes, IndexedDB stays.
CloseTab(t) ==
  /\ tab[t] # "closed"
  /\ "closeMidDrain" \in Allowed \/ ~Busy(t)
  /\ tab' = [tab EXCEPT ![t] = "closed"]
  /\ mem' = [mem EXCEPT ![t] = <<>>]
  /\ read' = [read EXCEPT ![t] = <<>>]
  /\ syncing' = [syncing EXCEPT ![t] = FALSE]
  /\ drain' = [d \in Drains |-> IF drain[d].tab = t THEN Idle ELSE drain[d]]
  /\ UNCHANGED <<net, idb, server, logged, told, opens>>

GoOffline == net /\ net' = FALSE /\ UNCHANGED <<tab, read, mem, idb, syncing, drain, server, logged, told, opens>>
GoOnline == ~net /\ net' = TRUE /\ UNCHANGED <<tab, read, mem, idb, syncing, drain, server, logged, told, opens>>

Next ==
  \/ \E t \in Tabs : OpenTab(t) \/ Hydrate(t) \/ CloseTab(t)
  \/ \E t \in Tabs, w \in Writes : SubmitQueued(t, w) \/ SubmitSaved(t, w) \/ SubmitLostAnswer(t, w)
  \/ \E t \in Tabs, d \in Drains : DrainStart(t, d)
  \/ \E d \in Drains : DrainSendOk(d) \/ DrainSendLostAnswer(d) \/ DrainSendFails(d) \/ DrainFinish(d)
  \/ GoOffline \/ GoOnline

Spec == Init /\ [][Next]_vars

Bound == Len(server) <= MaxServer

\* The rules.

\* No write is inserted twice.
NoDuplicate ==
  \A w \in Writes : Cardinality({i \in DOMAIN server : server[i] = w}) <= 1

\* A write the user was told is saved or queued is on the backend, or still
\* somewhere it will be sent from.
NoLoss ==
  \A w \in Writes : told[w] # "none" =>
    \/ Has(server, w)
    \/ Has(idb, w)
    \/ \E t \in Tabs : (tab[t] # "closed" /\ Has(mem[t], w)) \/ (tab[t] = "loading" /\ Has(read[t], w))

\* Writes reach the backend in the order the user made them.
Pos(w) == CHOOSE i \in DOMAIN logged : logged[i] = w
First(i) == \A k \in 1..(i - 1) : server[k] # server[i]
InOrder ==
  \A i, j \in DOMAIN server :
    (i < j /\ First(i) /\ First(j)) => Pos(server[i]) < Pos(server[j])
=============================================================================
