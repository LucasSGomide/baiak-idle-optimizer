#!/usr/bin/env bash
#
# Refuses a commit that changes a userscript without raising its `@version`.
#
# The tag is the delivery contract: Tampermonkey only fetches an update when @version goes *up*, so
# a behaviour change committed with a stale tag ships to nobody and fails silently — the panel
# simply lacks the control. That is 410ccff, which cost a session of recording against a stale copy
# before e1f7bf6 bumped it.
#
# Compares the *staged* content against `HEAD`, not against the working tree: what is being
# committed is what will be pushed and served. A file absent from HEAD is new, so there is nothing
# to raise from.
#
# Usage: version-guard.sh <file>...   (lefthook passes {staged_files})

set -euo pipefail

status=0

for file in "$@"; do
  # lefthook already filters by glob; this makes the script safe to point at any file list.
  case "$file" in
    *.user.js) ;;
    *) continue ;;
  esac

  # New file — no previous version to be behind.
  git cat-file -e "HEAD:$file" 2>/dev/null || continue

  staged=$(git show ":$file")
  head=$(git show "HEAD:$file")
  [ "$staged" = "$head" ] && continue

  version_of() { printf '%s\n' "$1" | sed -n 's|^// @version[[:space:]]*\([^[:space:]]*\).*|\1|p' | head -1; }
  staged_version=$(version_of "$staged")
  head_version=$(version_of "$head")

  if [ -z "$staged_version" ]; then
    echo "$file changed and carries no @version line — nothing can update from it."
    status=1
  elif [ "$staged_version" = "$head_version" ]; then
    echo "$file changed but @version is still $head_version."
    echo '  Raise it, or Tampermonkey will never fetch this change.'
    status=1
  # Only a *higher* version is fetched, so moving it down is the same silent failure as leaving it.
  elif [ "$(printf '%s\n%s\n' "$head_version" "$staged_version" | sort -V | head -1)" != "$head_version" ]; then
    echo "$file lowers @version from $head_version to $staged_version."
    echo '  Auto-update only fires on a higher version.'
    status=1
  fi
done

exit $status
