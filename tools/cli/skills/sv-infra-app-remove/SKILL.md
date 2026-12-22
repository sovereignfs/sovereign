---
name: sv-infra-app-remove
description: 'Take an app off this Sovereign instance while keeping its data: backup, sv app remove, clear what it leaves in the repository, push, deploy, verify, and what purging later involves. Use when the operator asks to remove, retire, stop or uninstall an app, or to clean up after one.'
---

# Remove an app

Everything is run as `./sv` from this repository. People lose the app the moment it is deployed. `./sv push`
and `./sv deploy` only when the operator has said yes, each time.

## 1. Settle what is wanted

- **Removing** stops the app and unregisters it at core. Its database, files and generated secrets stay on the server, and adding it
  again finds them.
- **Purging** deletes them for good. That is the operator's to run (step 5). Do not suggest it as the normal way.

Ask whether people have been told, and whether they need their data out first. A deployment that removes an app takes no backup: offer
`./sv backup` (`sv-infra-backup`), and say that it leaves out a container app's volumes.

## 2. Stage it (repository only)

```bash
./sv app remove <app>
./sv secret list             # any line that starts with <app>?
ls overrides/compose files   # anything of <app>'s?
```

The command only edits `suite.yml` and `suite.lock`. Clear the rest in the same change:

- **Secrets:** `./sv push` refuses while `secrets.age.yml` has any for an app that is gone. `./sv secret remove NAME --app <app>` for
  each. The value then exists only in git's history and on the server, so for one that opens stored data (an encryption
  key) the operator first confirms they have it kept.
- **`overrides/compose/<app>.yml`:** delete it. `./sv push` does not notice it, and then the server refuses the deployment.
- **`files/<app>/`:** harmless if left. Delete it only if the operator agrees that the app is not coming back.

Show the operator `git diff` and `git status --short`, and say what will happen on the server.

## 3. Push and deploy

```bash
./sv push -m "Remove <App>, because <why>"
./sv deploy       # "<app> is stopped and no longer registered; its data stays"
```

## 4. Verify

```bash
./sv status      # the app is gone, the others are healthy
./sv database    # its connections are free again
```

Then tell the operator what is left:

- the app's DNS record, theirs to delete;
- its database, role and files on the server, which a whole `./sv backup` still includes;
- the way back: `./sv rollback` while this is the last deployment, or adding the app again.

## 5. Purging, if the operator wants it

They run it, after a backup, and type the app's name to confirm: `./sv app remove <app> --purge`, then push and deploy. That deployment
backs up on the server first. Afterwards `sv` takes the finished purge out of `suite.yml`, and one more `./sv push` commits that.

For an app removed earlier, which `sv` no longer knows, they add it back to the repository with `./sv app add`, do
**not** deploy, and then remove it with `--purge`.

## Hard stops

- Never `--purge` or `--yes-delete-data`, and never write `purge:` into `suite.yml`.
- Never remove an app to fix a fault: that is `sv-infra-triage`.
- Never remove two apps in one deployment.
