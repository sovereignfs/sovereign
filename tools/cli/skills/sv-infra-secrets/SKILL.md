---
name: sv-infra-secrets
description: "Add, change, remove or rotate a secret on this Sovereign instance, such as the SMTP password, an app's API key or an app's client secret at core, without an agent ever seeing a value. Use when a password or token must be set, has expired or has leaked."
---

# Secrets

Everything is run as `./sv` from this repository. **The operator types every value; an agent never sees, asks
for, or repeats one.** If a value turns up in the chat, a log or a file, say so and treat it as leaked.

## 1. Which kind is it?

| Kind                                                   | Where              | How it changes                                        |
| ------------------------------------------------------ | ------------------ | ----------------------------------------------------- |
| Entered by the operator (SMTP password, API keys)      | `secrets.age.yml`  | `./sv secret set`, then push and deploy               |
| An app's client secret at core                         | Made on the server | `./sv secret rotate APP`, at once, with no deployment |
| Database passwords, core's signing and encryption keys | Made on the server | No command changes them; do not try                   |

```bash
./sv secret list    # names and owners, never values
```

## 2. Set or change one

1. Change it at its source first if it is an existing one (a new SMTP token at the mail provider, say), leaving the old one working.
2. The operator runs this in their own terminal and types the value at the hidden prompt:
   `./sv secret set NAME` for core (`SV_…`), or `./sv secret set NAME --app APP`.
   A container app must first list the name under a service's `secrets:` in `suite.yml`.
3. **Core and hosted apps keep the old value until their container is recreated**, and a new value alone does not cause that. Add or
   change a dated label in `overrides/compose/<name>.yml`, keeping what is already in the file:

   ```yaml
   services:
     core: # `app` for a hosted app
       labels:
         instance.secrets-changed: '2026-01-31'
   ```

   A container app is recreated by itself, and so is anything given a secret for the first time.

4. With the operator's yes: `./sv push -m "…"`, naming the secret and never its value, and `./sv deploy`.
5. Test what uses it: for SMTP, the operator has core send them a mail. Healthy containers prove nothing here.
6. Only then does the operator revoke the old value at its source.

**Never change a key that opens stored data like this** (often named `…_ENCRYPTION_KEY`): a new value makes what is already stored unreadable. Read
how the software itself changes it.

## 3. Rotate an app's client secret

Only when the operator asks. The old one stops working at once:

- **Hosted app:** `./sv secret rotate APP --yes`. The app restarts with the new one. Check its log and that sign-in works.
- **External app:** nobody can sign in to it until it has the new one. The operator should be ready to configure it, and reads it with
  `./sv app show APP --secret`.
- **Container app:** has none, and is refused.

## 4. Remove one

`./sv secret remove NAME [--app APP]` changes only the repository. Make sure nothing still needs it (a container app that lists it is
refused at the push), show the operator, then push and deploy.

## 5. If one leaked

Changing it at its source comes first, before any tidying: revoke, make a new one, then step 2. Removing it from the repository or from
git's history takes nothing back. If what leaked is an age key, use `sv-infra-keys`.

## Hard stops

- Never run `./sv secret set`, `./sv app show --secret` or `./sv secret rekey`: the operator does.
- Never pass a value on a command line, through a pipe, or in a file, and never put one in `suite.yml`, `files/` or `overrides/`.
- Never edit `secrets.age.yml` by hand or try to decrypt it.
