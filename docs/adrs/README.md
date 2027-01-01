# Architecture decision records

Short, permanent records of settled decisions: what was decided, why, and what
was rejected. A decision that changes what core does is also reflected in
[`docs/specs/core-app.md`](../specs/core-app.md).

Files are named `NNNN-short-slug.md`, numbered in order. A decision is never
edited after it is accepted; a later ADR supersedes it and says so.

| ADR                                                     | Decision                                                                                       | Status   |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------- |
| [0001](0001-app-icons-are-supplied-not-generated.md)    | The icons of an installed app are supplied by the operator, not generated from their logo      | Accepted |
| [0002](0002-the-past-of-a-book-is-opened-when-asked.md) | What a signed record was before is opened only when asked for, by a sealed note on the device  | Proposed |
| [0003](0003-a-past-is-emptied-and-not-removed.md)       | What records were before is forgotten by emptying the record that holds it, which itself stays | Proposed |
