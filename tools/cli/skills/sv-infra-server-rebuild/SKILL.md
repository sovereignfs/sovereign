---
name: sv-infra-server-rebuild
description: 'Guide the operator of this Sovereign instance through bringing it up on a new server from this repository and a backup, because the machine was lost or compromised or is being replaced. Use when the server is gone for good, must be rebuilt, or the instance is to move to another machine.'
---

# Rebuild or move the server

**The operator leads this and runs the steps marked (operator).** The agent prepares the repository, explains and checks. Read
the last section of `AGENTS.md` first, and any history this repository keeps of how the present server was made.

## 1. Is it needed?

If the server still answers, use `sv-infra-triage`. If it does not, the operator looks at the hosting provider's console before anything else: a
stopped or unreachable machine is not a lost one, and its disk holds what no backup does.

## 2. What will and will not come back

|                                                                 | Comes from                                                 |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| Versions and settings                                           | This repository                                            |
| Entered secrets                                                 | `secrets.age.yml`, opened with the operator's key          |
| Databases, hosted apps' data, people's files, generated secrets | The newest **backup held off the server**                  |
| Container apps' volumes                                         | **Nothing**, unless the operator copied them               |
| People deleted since the backup                                 | They come back; a new machine cannot know of the deletions |

```bash
ls -lt .backups/
```

No backup, or no key that opens it, means a new, empty instance. Say that before anyone builds anything.

**If this is a planned move**, the old server still runs. Agree a time, tell people, and take a whole `./sv backup` at the last moment:
whatever is done on the old server after it is lost. The operator copies the container apps' volumes themselves. Keep the old server,
switched off, until the new one has proved itself.

**If the old server was compromised**, treat every secret on it as known to others: `sv-infra-secrets` and `sv-infra-keys` before it
goes back into use. A restore brings back the generated secrets too, and `sv` cannot change those. Say so.

## 3. The new machine (operator)

- Debian or Ubuntu, with at least the memory and disk of the present one.
- The user in `server.user` of `suite.yml`, with `sudo` without a password, and the operator's SSH key.
- Open: the SSH port, 80 and 443 over TCP, and every port a container app publishes (`publish:` in `suite.yml`).
- On their own machine, an entry in `~/.ssh/config` for the new address, like the present one. They connect once by hand and compare the
  host key with what the provider's console shows, before accepting it.

## 4. Point everything at it

1. `server.host` in `suite.yml`: the new address. Show the diff. Leave `hostKey`; the next step writes it.
2. (operator) In DNS, every `A` record to the new address. The list is what `./sv doctor` prints under `DNS for …`: core, each hosted
   app, and each container app's host. Certificates cannot be issued until these are right.
3. Check at the source, since a local resolver may be behind: `dig +short NS <zone>`, then `dig +short A <name> @<one of those>`.
4. In a planned move, core stops being reachable for people about here. That is expected.

## 5. Prepare it

```bash
./sv server bootstrap    # only when the operator asks: installs Docker, makes the machine's key, and edits suite.yml
git diff                 # server.host, server.hostKey, a new recipient, secrets encrypted again
./sv doctor              # ports 80 and 443 fail until the first deployment; DNS must be right
```

The operator compares the new `hostKey` with the one they accepted. If it warns that the secrets are not yet readable by the server, they
run `./sv secret rekey`. The old server's public key is still among the recipients: when that machine is gone for good, the operator takes
its line out and rekeys. Then, with their yes, `./sv push`.

## 6. Restore, not deploy

With a backup, **do not run `./sv deploy` first**: the restore deploys the pushed commit itself, with the data. Prepare it with
`sv-infra-restore`; the operator runs `./sv restore PATH`. Everyone is signed out.

Without one, `./sv deploy` starts an empty instance. **The first account to sign up becomes the owner**, so the operator must be ready to
sign up the moment it is reachable.

## 7. Verify

- `./sv status` and `./sv doctor` clean, and each app's log.
- The operator signs in, opens an app, finds something they know, and has core send them a mail.
- Container apps set up again, if their volumes were lost.
- A whole `./sv backup` from the new server, copied off this machine.
- Wherever `AGENTS.md` or the repository's own documents name the server's address: prepare the change.

Only then does the operator delete the old server. Say once more what is on it that is nowhere else.

## Hard stops

- Never run `./sv restore`, create or delete a machine, or change DNS: the operator does.
- Never accept or skip a host key on the operator's behalf.
- Never point `server.host` at a new machine for any other task: the next deployment would go there.
