---
name: sv-infra-keys
description: "Guide the operator of this Sovereign instance through its age keys: making a recovery key, encrypting Console exports, turning on recovery of people's encrypted data (escrow), and what to do when a key is lost or exposed. Use when the operator asks about keys, about who can open backups and secrets, or has lost one."
---

# Keys

**The operator runs every command here except the reading ones.** The agent explains, checks the public side, and stages nothing that
involves a private key. Never read `~/.config/sovereign/age.key` or any other key file, even to check that it is right.

## What there is

| Key                     | Kept                                           | Opens                                          |
| ----------------------- | ---------------------------------------------- | ---------------------------------------------- |
| The operator's          | `~/.config/sovereign/age.key` on their machine | Backups and `secrets.age.yml`                  |
| A recovery key          | Offline, wherever they put it                  | The same, for what was made after it was added |
| The server's            | On the server                                  | `secrets.age.yml` only, never a backup         |
| The escrow key, if made | Offline                                        | People's encrypted data, of those covered      |

`secrets.recipients` in `suite.yml` holds the public halves. `sv` marks a recovery key there with a comment; no such comment means there
is none. **Then losing the operator's key loses every backup**, so raise it.

```bash
grep -A6 "recipients:" suite.yml      # public keys, safe to read
ls -l ~/.config/sovereign/age.key     # there, and readable by its owner only
```

## Make a recovery key

1. The operator runs `./sv key recovery` in their own terminal and writes down the line it shows **once**, or uses
   `--out /path/outside/this/repository`. It goes somewhere apart from this machine.
2. It also encrypts the secrets again for the new key. Show them `git diff`: a line in `suite.yml` and changed ciphertext.
3. With their yes, `./sv push` and `./sv deploy`. Only backups taken **after** that open with it, so suggest a new `./sv backup`.

`./sv key recovery --remove` takes it out again. What it could already open, it still can.

## Encrypt the Console's exports

`./sv key export` prints public keys only, so an agent may run it. The operator pastes the line into **Console, Data, Encryption**.

## Recovery of people's encrypted data (escrow)

Off unless the owner turns it on. **It lets the owner open everyone's encrypted data on the instance**, and each person is told before
they are covered. Without it, someone who loses their password, passkeys and recovery kit has lost that data for good. This is the
owner's decision about other people's data: lay out both sides and do not steer. If they want it, they run
`./sv key escrow --out /path/outside/this/repository`, keep that file offline, and paste the `sv-escrow-1…` line into **Console,
Settings, Recovery of encrypted data**. Opening one person's data later is in the toolkit's
[Operating](https://github.com/sovereignfs/sovereign/blob/main/docs/operating.md) guide, and is the operator's alone.

## A key was lost

First make sure that it is. The key is not in git, so a new machine starts without it: the operator looks on the one they used before, in
its backups, and in their password manager. If it turns up, they copy it to `~/.config/sovereign/age.key` (mode 600), and that is all.

Nothing stops running: the server has its own key. Do not deploy a change to the recipients or delete anything until this is settled.

- **There is a recovery key:** the operator puts it in place at `~/.config/sovereign/age.key` (mode 600), takes the lost key's line out of
  `secrets.recipients`, deletes the comment beside the one that is now theirs (or `--remove` would later take it out), runs
  `./sv secret rekey`, and makes a new recovery key.
- **There is none:** existing backups cannot be opened by anyone. Say so plainly. No single command makes a new operator's key for an
  existing instance; plan it with the operator and the toolkit's documentation before touching anything, and take a new backup as soon as
  a new key works.

## A key was exposed

Whoever has it can read every secret in this repository's history and any backup they can get hold of. Taking it off the recipients does
not undo that. In this order:

1. The operator changes each entered secret at its source (`sv-infra-secrets`), beginning with what does most harm.
2. They run `./sv key recovery --out …` to make a new key, put it in place as theirs as above, take the exposed key's line out, and run
   `./sv secret rekey`. Push and deploy with their yes, then a new backup.
3. Old backups that the exposed key opens are a risk wherever they are kept: the operator decides what to do with each.
4. Backups also hold secrets made on the server, which have no command to change. If one may have been taken, say that this is beyond
   what `sv` can repair by itself.

## Hard stops

- Never open, print, copy, move or make a private key, and never ask for one in the chat.
- Never remove a recipient, or suggest it, before another key is known to open the secrets.
- Never put a key inside this repository.
