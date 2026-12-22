---
name: sv-infra-backup
description: "Take a backup of this Sovereign instance, whole or of core or one app, check it, say what it leaves out, and get a copy off this machine. Use when the operator asks for a backup, asks how old the last one is, or is about to upgrade core, change an app's version or remove an app."
---

# Back up this instance

Everything is run as `./sv` from this repository. A backup holds real people's data and every secret of the
instance. `./sv backup` changes nothing that runs, but take one only when the operator asks, each time.

## 1. What exists already

```bash
ls -l ~/.config/sovereign/age.key    # is the key on this machine? Never open it
ls -lt .backups/
```

**Without the key here, `./sv backup` is refused.** The operator brings it over from wherever it is, such as the machine they used before.
Do not suggest `./sv setup` or a new key instead: the server encrypts backups to the recipients it was last deployed with.

The name says when it was taken (UTC) and what it holds: `sovereign-<host>-<time>-<scope>.tar.age`. No folder, or an empty one, means
there is **no backup in this checkout**; say so, and ask whether the operator keeps copies elsewhere.

A deployment also makes its own, before core's version changes and before a purge or a restore. Those stay on the server: no `sv`
command lists or fetches them, and losing the server loses them. Never count them as the operator's backup.

## 2. Take it

```bash
./sv backup                          # everything: the usual choice
./sv backup --core                   # core alone
./sv backup --app NAME --app NAME    # one or more hosted apps
```

Take the whole instance unless the operator wants less: a part can be restored from it later. It is refused while a deployment runs
(exit 3: wait, then run it again). It can take some minutes, so do not cut it short.

What it holds: the databases, the apps' data, the files people uploaded, and the server's generated secrets. What it does **not**:

- **The volumes of container apps.** A database that the instance gives one is in a whole backup, its volumes are not.
  `--app` refuses a container app.
- **External apps**, which keep their data where they run.
- **This repository.** `suite.yml`, `suite.lock` and `secrets.age.yml` are in git.

## 3. Check it

Finished means the command said `Saved … encrypted to your keys` and exited 0. It opens the start of the file with the operator's key
before saying so. That shows the key fits, not that a restore would work: never call a backup tested unless it has been restored.

Report the file, its size, its scope, and every line that began `Not in it`. A whole backup much smaller than the one before is worth
raising.

## 4. Get it off this machine

`.backups/` is ignored by git and is one disk. Suggest the operator copies the file somewhere else; they choose where and do it. The
key matters as much: without `~/.config/sovereign/age.key`, or a recovery key from `./sv key recovery`, no backup can be opened. Ask
whether a copy of the key is kept apart from this machine. Do not look at the key.

An export from the Console (`./sv export open FILE`) is a copy to keep, not a backup: `./sv restore` refuses it.

## Hard stops

- Never `./sv backup --unencrypted`: it writes every secret in the clear. The operator runs it, if anyone does.
- Never open, decrypt, unpack, move, upload or commit a backup, and never read an age key.
- Never delete an old backup, here or on the server, unless the operator names the file.
- Never fetch the server's own copies with `ssh` or `scp`. If one is needed, say so: the operator does that.
