---
name: sv-infra-health-check
description: 'Read-only check of this Sovereign instance when nothing is known to be wrong: health, disk, database connections, errors in the logs, age of the last backup, newer versions available. Use when the operator asks how the instance is doing, for a routine check, or what is out of date.'
---

# Check this instance

All of this only reads, so it may run on its own. It changes nothing: what it finds is reported, and fixed with another skill. If
something is already known to be broken, use `sv-infra-triage` instead.

## 1. Health

These do not depend on each other, so run them together:

```bash
./sv status
./sv doctor
./sv database
git fetch && git status -sb
```

- **Status:** every app healthy, and nothing listed as on the server and not in `suite.yml`. It says the repository is ahead after any
  commit; what counts is whether this prints anything:
  `git diff --stat <deployed-commit> HEAD -- suite.yml suite.lock secrets.age.yml overrides files`
- **Doctor:** no `FAIL` or `warn`. It fails on disk only below 1 GB, so report the figure and raise it under 5 GB. For a name that
  does not resolve, ask the domain's own nameserver first: `dig +short NS <zone>`, then `dig +short A <host> @<one of those>`.
- **Database:** how many connections are left to share out.

## 2. Logs

`status` and `doctor` show one moment. An app can run out of connections in a burst and look healthy a second later, so read the logs
of everything, a few at a time:

```bash
{ printf 'core\nproxy\ndatabase\n'; ./sv app list | cut -f1; } | xargs -P 4 -I{} sh -c '
  out=$(./sv logs "$1" --lines 500 2>&1) || out="error: could not read the logs: $out"
  hits=$(printf "%s\n" "$out" | grep -iE "error|fatal|panic|refused|too many|out of memory" |
    grep -vE "Server Reference ID|Failed to find Server Action|Invalid Server Actions" |
    sed -E "s/[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9:.]+(Z| UTC)?( \\[[0-9]+\\])?//; s/requestID: [a-z0-9]+//" | cut -c1-160 | sort | uniq -c | sort -rn | head -5)
  printf "## %s\n%s\n" "$1" "${hits:-nothing}"' _ {}

# when connections ran out, by hour (UTC) and database role; the first line is how far back the log goes
./sv logs database --lines 3000 | sed -nE '1p; s/^([0-9-]+ [0-9]{2}):.*too many connections for role "([^"]+)".*/\1h \2/p' | uniq -c
```

- `too many connections for role "…"`: that app went over its limit. Say when and how often; `sv-infra-database` explains why it happens
  and what to change.
- Left out above: `Server Reference ID did not match`, `Failed to find Server Action` and `Invalid Server Actions`. They are mostly
  strangers probing. If people report a page failing just after a deployment, look at them again: an old tab gives the same error.
- Anything else that repeats: read around it with `./sv logs <name> --lines 2000` before calling it a problem. Give times: 500 lines
  may be an hour in one app and a month in another.

Logs can hold people's addresses and account IDs. Quote the error, not the person.

## 3. Backups

```bash
ls -l ~/.config/sovereign/age.key    # there or not; never open it
ls -lt .backups/
```

If the key is not on this machine, no backup can be taken or opened from here: that goes near the top of the report. Say when the last one
was taken, or that this checkout has none. Raise it if there is none, if it is over a week old, or if a version has changed since.
`sv-infra-backup` takes one.

## 4. Newer versions

The toolkit, core, and the hosted apps whose images are on GitHub's registry:

```bash
for repo in sovereignfs/sovereign $(./sv app list | awk -F'\t' '$2 == "hosted" && sub("^ghcr.io/", "", $4) {sub("[:@].*", "", $4); print $4}'); do
  (
    token=$(curl -s "https://ghcr.io/token?scope=repository:$repo:pull" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
    curl -s -H "Authorization: Bearer $token" "https://ghcr.io/v2/$repo/tags/list?n=1000" | python3 -c "
import sys, json, re
tags = [t for t in json.load(sys.stdin)['tags'] if re.fullmatch(r'\d+\.\d+\.\d+', t)]
print('$repo', max(tags, key=lambda t: tuple(map(int, t.split('.')))))"
  ) &
done
echo "toolkit $(npm view @sovereignfs/cli version)"
wait
```

`sovereignfs/sovereign` is core. Compare with `suite.yml` and `package.json`. An app missing from the output could not be looked up: say that, not
that it is current. For a container app, look at its project's own releases and count only full ones: registries mix them with test builds.

A newer version is news, not a fault. Read its release notes before recommending it.

## 5. Report

Lead with the verdict in one sentence, then only what needs attention, worst first: what it is, the evidence and its time, and which
skill deals with it. Then one line for what was fine, and one for anything that could not be checked. Do not call the instance healthy
on `status` alone.

## Hard stops

- Nothing here pushes, deploys, backs up or changes a setting. Finding a problem is not permission to fix it.
- Never reach the server around `./sv`.
